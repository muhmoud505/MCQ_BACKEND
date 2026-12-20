const OpenAI = require("openai");
const Question=require('../models/Question');
const Subject=require('../models/Subject');
const parseBulkText=require('../utils/parseBulkText');
const mongoose = require('mongoose');
const groqApiKey = process.env.GROQ_API_KEY?.trim() || process.env.GROK_API_KEY?.trim();
const groq = groqApiKey ? new OpenAI({
  apiKey: groqApiKey,
  baseURL: 'https://api.groq.com/openai/v1',
}) : null;

const generateQuestions = async (req,res)=>{
    try{
        const {subjectId,notesText}=req.body ?? {};
        if(typeof notesText !== 'string' || notesText.trim().length < 20 || notesText.trim().length > 20000){
            return res.status(400).json({
                success:false,
                error:'Notes must contain 20–20,000 characters.'
            })
        }
        if (!groq) {
            return res.status(503).json({ success: false, error: 'AI question generation is unavailable. The server is missing its Groq API key.' });
        }
        if (
  typeof subjectId !== 'string' ||
  !mongoose.isObjectIdOrHexString(subjectId)
) {
  return res.status(400).json({
    success: false,
    error: 'Invalid subject ID',
  });
}

const subject = await Subject.findOne({
  _id: subjectId,
  userId: req.user._id,
});
        if(!subject){
            return res.status(404).json({
                success:false,
                error:'Subject not found.'
            })
        }
        const prompt=`
        You are an expert computer science tutor. 
      Based on the following notes, generate 5 high-quality flashcards.
      
      Format EXACTLY like this:
      Question text here?
      > Answer text here.
      
      Rules:
      - Separate each question with an empty line.
      - Do not add numbers (1, 2, 3) or bullet points.
      - Keep questions concise.
      - Keep answers clear and accurate.
      
      Notes:
      ${notesText}
        `
        const completion = await groq.chat.completions.create({
            model: 'openai/gpt-oss-120b', // ✅ Use a Groq-supported model
            messages:[{role:'user',content:prompt}],
            temperature:0.7,
        });
        const generatedText = completion.choices?.[0]?.message?.content;
        const questionsToInsert = parseBulkText(
  generatedText,
  subject._id
).slice(0, 5).map((question) => ({
  ...question,
  userId: req.user._id,
}));
        if(questionsToInsert.length===0){
            return res.status(500).json({
                success:false,
                error:'AI failed to generate questions. Please try again with more detailed notes.'
            });
        }
        const createdQuestions = await Question.insertMany(
  questionsToInsert
);

await Subject.updateOne(
  {
    _id: subject._id,
    userId: req.user._id,
  },
  {
    $inc: {
      questionCount: createdQuestions.length,
    },
  }
);
        return res.status(201).json({
            success:true,
            message:`AI generated ${createdQuestions.length} questions.`,
            count :createdQuestions.length,
        })

    }catch(error){
    console.error('❌ generateQuestions error:', error);
    res.status(500).json({
        success:false,
        error:'Failed to generate AI questions'
    })
    }
}

const explainMistake=async(req,res)=>{
    try{
        const {question,correctAnswer,userAnswer}=req.body ?? {};
        if (![question, correctAnswer, userAnswer].every((value) =>
          typeof value === 'string' && value.trim().length > 0 && value.length <= 2000)) {
            return res.status(400).json({
                success:false,
                error:'Question and answers must be nonempty strings of at most 2,000 characters'
            });
        }
        if (!groq) {
            return res.status(503).json({ success: false, error: 'AI explanation is unavailable. The server is missing its Groq API key.' });
        }
        const prompt = `
      You are a helpful computer science tutor.
      The user was asked this question: "${question}"
      The correct answer is: "${correctAnswer}"
      The user incorrectly chose: "${userAnswer}"
      
      In 2-3 sentences, explain specifically WHY the user's choice is incorrect and WHY the correct answer is right. 
      Be encouraging but direct. Do not use conversational filler (e.g., "Sure, I can help with that").
    `;
    const completion=await groq.chat.completions.create({
      model: 'openai/gpt-oss-120b', // Your Groq model
        messages:[{role:'user',content:prompt}],
        temperature:0.7,
    });
    const explanation=completion.choices?.[0]?.message?.content?.trim();
    if (!explanation) {
        return res.status(502).json({ success: false, error: 'The AI returned an empty explanation. Please try again.' });
    }
    res.status(200).json({
        success:true,
        explanation:explanation
    });
    }catch(error){
        console.error('❌ explainMistake error:', error);
        res.status(500).json({
            success:false,
            error:'Failed to generate explanation'
        });
    }
}

module.exports={generateQuestions,explainMistake};
