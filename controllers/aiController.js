const OpenAI = require("openai");
const Question=require('../models/Question');
const Subject=require('../models/Subject');
const parseBulkText=require('../utils/parseBulkText');
const groqApiKey = process.env.GROQ_API_KEY?.trim() || process.env.GROK_API_KEY?.trim();
const groq = groqApiKey ? new OpenAI({
  apiKey: groqApiKey,
  baseURL: 'https://api.groq.com/openai/v1',
}) : null;

const generateQuestions = async (req,res)=>{
    try{
        const {subjectId,notesText}=req.body ?? {};
        if(typeof notesText !== 'string' || notesText.trim().length < 20){
            return res.status(400).json({
                success:false,
                error:'Please provide more text to generate questions.'
            })
        }
        if (!groq) {
            return res.status(503).json({ success: false, error: 'AI question generation is unavailable. The server is missing its Groq API key.' });
        }
        const subject = await Subject.findById(subjectId);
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
        const questionsToInsert=parseBulkText(generatedText,subjectId);
        if(questionsToInsert.length===0){
            return res.status(500).json({
                success:false,
                error:'AI failed to generate questions. Please try again with more detailed notes.'
            });
        }
        const createdQuestions=await Question.insertMany(questionsToInsert,
            {
                runValidators:true,
            }
        );
        await subject.incrementQuestionCountBy(createdQuestions.length);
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
module.exports={generateQuestions};
