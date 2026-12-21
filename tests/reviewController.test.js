const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { randomUUID } = require('node:crypto');
const { withReviewIds, isReviewId } = require('../utils/reviewAttempt');

function fixture({ missing = false, duplicateRace = false } = {}) {
  const records = [];
  const calls = [];
  const session = { id: 'mock-session' };
  const question = {
    _id: 'question', subjectId: 'subject', type: 'multiple_choice',
    correctCount: 0, incorrectCount: 0, interval: 1, easeFactor: 2.5,
    repetition: 1, lastReviewed: new Date('2026-12-19T12:00:00Z'),
    save: async (options) => {
      assert.equal(options.session, session);
      calls.push('save');
    },
  };
  // Query stub supports both awaited plain queries and session queries.
  const query = (result) => ({
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
    async session(s) { assert.equal(s, session); return result; },
  });
  const Question = {
    findOne(filter) {
      assert.equal(filter.userId, 'account-a');
      return query(missing || filter._id !== 'question' ? null : question);
    },
  };
  const ReviewHistory = {
    findOne(filter) {
      return query(records.find((r) =>
        r.userId === filter.userId && r.reviewId === filter.reviewId
      ) || null);
    },
    exists(filter) {
      assert.equal(filter.userId, 'account-a');
      return query(records.some((r) => r.userId === filter.userId &&
        r.questionId === filter.questionId &&
        +r.reviewedAt === +filter.reviewedAt));
    },
    async create(items, options) {
      assert.equal(options.session, session);
      records.push(...items);
      calls.push(items[0].kind);
    },
  };
  const mongoose = {
    connection: {
      async transaction(fn) {
        calls.push('transaction');
        const result = await fn(session);
        if (duplicateRace) {
          // Simulate a duplicate-key loser reading the committed winner.
          const error = new Error('duplicate key');
          error.code = 11000;
          throw error;
        }
        return result;
      },
    },
  };
  const mocks = {
    mongoose,
    '../models/Question': Question,
    '../models/Subject': {},
    '../models/ReviewHistory': ReviewHistory,
    '../utils/parseBulkText': require('../utils/parseBulkText'),
    '../utils/srs': require('../utils/srs'),
    '../utils/questionFields': require('../utils/questionFields'),
    '../utils/reviewAttempt': require('../utils/reviewAttempt'),
  };
  const source = fs.readFileSync(path.join(__dirname, '../controllers/questionController.js'), 'utf8');
  const context = {
    console,
    module: { exports: {} },
    require: (name) => {
      if (!(name in mocks)) throw new Error('Unexpected dependency: ' + name);
      return mocks[name];
    },
  };
  vm.runInNewContext(source, context);
  const req = {
    user: { _id: 'account-a' },
    params: { id: 'question' },
    body: { rating: 4, isCorrect: false, reviewId: randomUUID() },
  };
  const res = {
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; },
  };
  return { controller: context.module.exports, question, records, calls, req, res };
}

test('review writes history and question progress in the same session', async () => {
  const { controller, question, records, calls, req, res } = fixture();
  await controller.updateQuestionReview(req, res);
  assert.equal(res.code, 200);
  assert.deepEqual(calls, ['transaction', 'legacy', 'save', 'review']);
  assert.equal(records[0].kind, 'legacy');
  assert.equal(records[1].rating, 1);
  assert.equal(records[1].reviewId, req.body.reviewId);
  assert.equal(records[1].requestedRating, 4);
  assert.equal(records[1].requestedIsCorrect, false);
  assert.equal(res.body.replayed, false);
  assert.equal(records[1].isCorrect, false);
  assert.equal(question.incorrectCount, 1);
  assert.equal(records[1].userId, 'account-a');
});

test('another account cannot create review history for a missing owned question', async () => {
  const { controller, records, req, res } = fixture({ missing: true });
  await controller.updateQuestionReview(req, res);
  assert.equal(res.code, 404);
  assert.equal(records.length, 0);
});

test('identical retry returns success without incrementing counts or history', async () => {
  const { controller, question, records, calls, req, res } = fixture();
  await controller.updateQuestionReview(req, res);
  const lastReviewed = +question.lastReviewed;
  await controller.updateQuestionReview(req, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.replayed, true);
  assert.equal(question.incorrectCount, 1);
  assert.equal(+question.lastReviewed, lastReviewed);
  assert.equal(records.filter((r) => r.kind === 'review').length, 1);
  assert.equal(calls.filter((c) => c === 'save').length, 1);
});

test('same key rejects changed original rating, correctness or question', async () => {
  const { controller, records, req, res } = fixture();
  await controller.updateQuestionReview(req, res);
  req.body.rating = 1; // same normalized rating, different original request
  await controller.updateQuestionReview(req, res);
  assert.equal(res.code, 409);
  req.body.rating = 4;
  req.body.isCorrect = true;
  await controller.updateQuestionReview(req, res);
  assert.equal(res.code, 409);
  req.body.isCorrect = false;
  req.params.id = 'other-question';
  await controller.updateQuestionReview(req, res);
  assert.equal(res.code, 409);
  assert.equal(records.filter((r) => r.kind === 'review').length, 1);
});

test('a fresh review ID counts a new attempt', async () => {
  const { controller, question, records, req, res } = fixture();
  await controller.updateQuestionReview(req, res);
  req.body.reviewId = randomUUID();
  await controller.updateQuestionReview(req, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.replayed, false);
  assert.equal(question.incorrectCount, 2);
  assert.equal(records.filter((r) => r.kind === 'review').length, 2);
});

test('missing or malformed review ID cannot change progress', async () => {
  const { controller, calls, req, res } = fixture();
  delete req.body.reviewId;
  await controller.updateQuestionReview(req, res);
  assert.equal(res.code, 400);
  req.body.reviewId = 'invalid';
  await controller.updateQuestionReview(req, res);
  assert.equal(res.code, 400);
  assert.deepEqual(calls, []);
});

test('duplicate-key recovery reads the committed result', async () => {
  const { controller, records, req, res } = fixture({ duplicateRace: true });
  await controller.updateQuestionReview(req, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.replayed, true);
  assert.equal(records.filter((r) => r.kind === 'review').length, 1);
});

test('quiz occurrences get fresh UUIDs without mutating question documents', () => {
  const original = { _id: 'question' };
  const hydrated = { toObject: () => ({ _id: 'fallback' }) };
  const first = withReviewIds([original, hydrated]);
  const second = withReviewIds([original, hydrated]);
  assert.equal(first[1]._id, 'fallback');
  assert.equal(original.reviewId, undefined);
  assert.equal(new Set([...first, ...second].map((q) => q.reviewId)).size, 4);
  assert.ok([...first, ...second].every((q) => isReviewId(q.reviewId)));
});
