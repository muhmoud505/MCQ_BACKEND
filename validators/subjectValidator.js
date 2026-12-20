const { body, param } = require('express-validator');

const subjectIdRules = () => [
  param('id').isMongoId().withMessage('Invalid subject ID'),
];

const subjectRules = () => [
  body('name').isString().bail().trim()
    .isLength({ min: 1, max: 100 }).withMessage('Subject name must contain 1–100 characters'),
  body('description').optional().isString().bail().trim()
    .isLength({ max: 200 }),
  body('icon').optional().isString().bail().isLength({ max: 10 }),
];

module.exports = { subjectIdRules, subjectRules };
