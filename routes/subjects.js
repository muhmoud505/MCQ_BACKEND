const express=require('express');
const router=express.Router();
const validate = require('../middleware/validate');
const { subjectRules, subjectIdRules } = require('../validators/subjectValidator');
const {
  getSubjects,
  getSubjectById,
  createSubject,
  updateSubject,
  deleteSubject,
} = require('../controllers/subjectController');

router
  .route('/')
  .get(getSubjects)
  .post(subjectRules(), validate, createSubject);

router
  .route('/:id')
  .get(subjectIdRules(), validate, getSubjectById)
  .put(subjectIdRules(), subjectRules(), validate, updateSubject)
  .delete(subjectIdRules(), validate, deleteSubject);

module.exports = router;