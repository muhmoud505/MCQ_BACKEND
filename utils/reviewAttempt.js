const { randomUUID } = require('node:crypto');

const isReviewId = (value) =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);

// Each new quiz occurrence gets a different ID, including fallback results.
const withReviewIds = (questions) => questions.map((question) => ({
  ...(typeof question.toObject === 'function' ? question.toObject() : question),
  reviewId: randomUUID(),
}));

module.exports = { isReviewId, withReviewIds };
