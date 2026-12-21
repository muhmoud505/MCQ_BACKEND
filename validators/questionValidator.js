const { isReviewId } = require('../utils/reviewAttempt');
const { body, param } = require('express-validator');

const questionIdRules = () => [
  param('id')
    .isString()
    .bail()
    .isMongoId()
    .withMessage('Invalid question ID'),
];

const questionRules = () => [
  body('question')
    .isString()
    .bail()
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('Question must contain 1–500 characters'),

  body('answer')
    .isString()
    .bail()
    .trim()
    .isLength({ min: 1, max: 1000 })
    .withMessage('Answer must contain 1–1000 characters'),

  body('difficulty')
    .optional()
    .isString()
    .bail()
    .isIn(['easy', 'medium', 'hard'])
    .withMessage('Invalid difficulty'),

  body('type')
    .isString()
    .bail()
    .isIn([
      'flashcard',
      'multiple_choice',
      'true_false',
    ])
    .withMessage('Invalid question type'),

  body('explanation')
    .optional()
    .isString()
    .bail()
    .trim()
    .isLength({ max: 1000 }),

  body('codeSnippet')
    .optional()
    .isString()
    .bail()
    .trim()
    .isLength({ max: 2000 }),

  body('codeLanguage')
    .optional()
    .isString()
    .bail()
    .isLength({ max: 100 }),

  body().custom((data) => {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Invalid question data');
    }

    if (data.type === 'multiple_choice') {
      const { options, correctOptionIndex } = data;

      if (
        !Array.isArray(options) ||
        options.length < 2 ||
        options.length > 6
      ) {
        throw new Error(
          'Provide between 2 and 6 options'
        );
      }

      if (
        options.some(
          (option) =>
            typeof option !== 'string' ||
            !option.trim() ||
            option.trim().length > 1000
        )
      ) {
        throw new Error('Invalid answer options');
      }

      const normalizedOptions = options.map(
        (option) => option.trim().toLowerCase()
      );

      if (
        new Set(normalizedOptions).size !==
        options.length
      ) {
        throw new Error(
          'Duplicate options are not allowed'
        );
      }

      if (
        !Number.isInteger(correctOptionIndex) ||
        correctOptionIndex < 0 ||
        correctOptionIndex >= options.length
      ) {
        throw new Error(
          'Invalid correct option index'
        );
      }

      if (
        typeof data.answer !== 'string' ||
        data.answer.trim() !==
          options[correctOptionIndex].trim()
      ) {
        throw new Error(
          'Answer must match the correct option'
        );
      }
    }

    if (data.type === 'true_false') {
      if (typeof data.correctBoolean !== 'boolean') {
        throw new Error(
          'True/false questions require a boolean answer'
        );
      }

      const expectedAnswer = data.correctBoolean
        ? 'true'
        : 'false';

      if (
        typeof data.answer !== 'string' ||
        data.answer.trim().toLowerCase() !== expectedAnswer
      ) {
        throw new Error(
          'Answer must match the correct boolean'
        );
      }
    }

    return true;
  }),
];

const createQuestionRules = () => [
  body('subjectId')
    .isString()
    .bail()
    .isMongoId()
    .withMessage('Invalid subject ID'),

  ...questionRules(),
];

const updateQuestionRules = () => [
  ...questionIdRules(),
  ...questionRules(),
];

const bulkCreateQuestionRules = () => [
  body('subjectId')
    .isString()
    .bail()
    .isMongoId()
    .withMessage('Invalid subject ID'),

  body('rawText')
    .isString()
    .bail()
    .trim()
    .isLength({ min: 1, max: 50000 })
    .withMessage('Invalid bulk question text'),
];

const reviewQuestionRules = () => [
  ...questionIdRules(),

  body('reviewId')
    .custom(isReviewId)
    .withMessage('A valid reviewId is required. Start a new quiz.'),

  body('rating')
    .custom((value) => {
      if (![1, 2, 3, 4].includes(value)) {
        throw new Error('Rating must be 1, 2, 3 or 4');
      }

      return true;
    }),

  body('isCorrect')
    .optional()
    .custom((value) => {
      if (typeof value !== 'boolean') {
        throw new Error('isCorrect must be a boolean');
      }

      return true;
    }),
];

module.exports = {
  questionIdRules,
  createQuestionRules,
  updateQuestionRules,
  bulkCreateQuestionRules,
  reviewQuestionRules,
};