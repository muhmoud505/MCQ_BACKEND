const express=require('express');
const router=express.Router();

const { getStats, searchQuestions } = require('../controllers/misController'); 
const { generateQuestions } = require('../controllers/aiController');
router.get('/stats', getStats);
router.get('/search', searchQuestions);
router.post('/ai/generate',generateQuestions);

module.exports=router;