const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function fixture({ missing = false } = {}) {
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
  const Question = {
    findOne(filter) {
      assert.equal(filter.userId, 'account-a');
      assert.equal(filter._id, 'question');
      return { session: async (s) => {
        assert.equal(s, session);
        return missing ? null : question;
      } };
    },
  };
  const ReviewHistory = {
    exists(filter) {
      assert.equal(filter.userId, 'account-a');
      return { session: async (s) => {
        assert.equal(s, session);
        return false;
      } };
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
        return fn(session);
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
    body: { rating: 4, isCorrect: false },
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
