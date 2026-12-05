const express=require('express');
const router=express.Router();

const { getStats, searchQuestions } = require('../controllers/misController'); 
const { generateQuestions,explainMistake } = require('../controllers/aiController');
router.get('/stats', getStats);
router.get('/search', searchQuestions);
router.post('/ai/generate',generateQuestions);
router.post('/ai/explain',explainMistake);
module.exports=router;