const { test } = require('node:test');
const assert = require('node:assert/strict');
const { summarizeStudyActivity } = require('../utils/studyActivity');
const parseBulkText = require('../utils/parseBulkText');
const pickQuestionFields = require('../utils/questionFields');

const today = new Date('2026-12-20T04:00:00Z');

test('three repeated review dates preserve a three-day streak', () => {
  const result = summarizeStudyActivity([
    { _id: '2026-12-18', reviewCount: 2 },
    { _id: '2026-12-19', reviewCount: 1 },
    { _id: '2026-12-20', reviewCount: 3 },
  ], [], today);
  assert.equal(result.streak, 3);
  assert.equal(result.weeklyActivity.length, 7);
  assert.equal(result.weeklyActivity.at(-1).count, 3);
});

test('yesterday keeps streak alive but a gap breaks it', () => {
  const result = summarizeStudyActivity([
    { _id: '2026-12-17', reviewCount: 4 },
    { _id: '2026-12-19', reviewCount: 1 },
  ], [], today);
  assert.equal(result.streak, 1);
  assert.equal(result.weeklyActivity.at(-1).studied, false);
});

test('legacy dates establish activity without invented attempt counts', () => {
  const result = summarizeStudyActivity([
    { _id: '2026-12-20', reviewCount: 1 },
  ], [{ _id: '2026-12-19' }], today);
  assert.equal(result.streak, 2);
  assert.equal(result.weeklyActivity.at(-2).studied, true);
  assert.equal(result.weeklyActivity.at(-2).count, 0);
  assert.equal(result.weeklyActivity.at(-2).hasLegacyEvidence, true);
});

test('empty history does not produce a streak', () => {
  assert.equal(summarizeStudyActivity([], [], today).streak, 0);
});

test('bulk import recognizes flashcards, MCQs and true/false', () => {
  const questions = parseBulkText(
    'What is JS?\n> A language\n\nPick a database\n- MongoDB\n- React\n> MongoDB\n\nJS runs in Node?\n> True',
    'subject'
  );
  assert.deepEqual(questions.map((q) => q.type), ['flashcard', 'multiple_choice', 'true_false']);
  assert.equal(questions[1].correctOptionIndex, 0);
  assert.equal(questions[2].correctBoolean, true);
});

test('bulk import skips duplicate or oversized options and missing answers', () => {
  assert.equal(parseBulkText('Q\n- React\n- react\n> React', 'subject').length, 0);
  assert.equal(parseBulkText('Q\n- a\n- b\n- c\n- d\n- e\n- f\n- g\n> a', 'subject').length, 0);
  assert.equal(parseBulkText('Q\n- a\n- b\n> c', 'subject').length, 0);
  assert.equal(parseBulkText('Q'.repeat(501) + '\n> A', 'subject').length, 0);
});

test('question updates cannot transfer ownership or retain old type fields', () => {
  const result = pickQuestionFields({
    type: 'flashcard', question: 'Q', answer: 'A',
    userId: 'other', subjectId: 'other', correctCount: 100,
    options: ['one', 'two'], correctOptionIndex: 0, correctBoolean: true,
  });
  assert.equal(result.userId, undefined);
  assert.equal(result.subjectId, undefined);
  assert.equal(result.correctCount, undefined);
  assert.deepEqual(result.options, []);
  assert.equal(result.correctOptionIndex, null);
  assert.equal(result.correctBoolean, null);
});
