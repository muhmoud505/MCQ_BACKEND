const express=require('express');
const router=express.Router();
const { rateLimit } = require('express-rate-limit');

const { getStats, searchQuestions } = require('../controllers/misController'); 
const { generateQuestions,explainMistake } = require('../controllers/aiController');
router.get('/stats', getStats);
router.get('/search', searchQuestions);
// These routes are mounted after protect, so limits are keyed to the account.
const aiLimit = (limit) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'AI request limit reached. Please try again later.' },
});
router.post('/ai/generate', aiLimit(5), generateQuestions);
router.post('/ai/explain', aiLimit(30), explainMistake);
module.exports=router;