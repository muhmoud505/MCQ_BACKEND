const express = require('express');
const router = express.Router();

const {
  getQuestions,
  getQuestionById,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  updateQuestionReview,
  getQuizQuestions,
  bulkCreateQuestions,
  getDailyQuizQuestions,
} = require('../controllers/questionController');

const validate = require('../middleware/validate');

const {
  questionIdRules,
  createQuestionRules,
  updateQuestionRules,
  bulkCreateQuestionRules,
  reviewQuestionRules,
} = require('../validators/questionValidator');

router
  .route('/')
  .get(getQuestions)
  .post(
    createQuestionRules(),
    validate,
    createQuestion
  );

router.get('/quiz', getQuizQuestions);

router.get('/daily', getDailyQuizQuestions);

router.post(
  '/bulk',
  bulkCreateQuestionRules(),
  validate,
  bulkCreateQuestions
);

router
  .route('/:id')
  .get(
    questionIdRules(),
    validate,
    getQuestionById
  )
  .put(
    updateQuestionRules(),
    validate,
    updateQuestion
  )
  .delete(
    questionIdRules(),
    validate,
    deleteQuestion
  );

router.patch(
  '/:id/review',
  reviewQuestionRules(),
  validate,
  updateQuestionReview
);

module.exports = router;