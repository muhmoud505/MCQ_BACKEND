const  mongoose = require('mongoose');
const Question=require('../models/Question');
const Subject=require('../models/Subject');
const parseBulkText=require('../utils/parseBulkText');
const { calculateNextReview } = require('../utils/srs');

const getQuestions=async(req,res)=>{
    try {
        const {subjectId,page=1,limit=20}=req.query;
        const filter = subjectId ? {subjectId}:{};
        const pageNum=parseInt(page);
        const limitNum=parseInt(limit);
        const skip=(pageNum-1)*limitNum;
        const total= await Question.countDocuments(filter);
        const questions=await Question.find(filter)
        .sort({createdAt:-1})
        .skip(skip)
        .limit(limitNum);
        res.status(200).json({
            success:true,
            count:questions.length,
            total,
            totalPages:Math.ceil(total/limitNum),
            currentPage:pageNum,
            data:questions,
        })
    } catch (error) {
        console.error('❌ getQuestions error:', error);
        res.status(500).json({
            success:false,
            error:'Failed to fetch questions',
            message:'Server error'
        })
    }
}

const getQuestionById=async(req,res)=>{
    try {
        const question= await Question.findById(req.params.id);
        if(!question){
            return res.status(404).json({
                success:false,
                error:'Question not found'
            })
        }
        res.status(200).json({
            success:true,
            data:question
        })
    } catch (error) {
        console.error('❌ getQuestionById error:', error);
        res.status(500).json({
            success:false,
            error:'Failed to fetch question',
            message:error.message
        })
    }
}

const createQuestion= async(req,res)=>{
    try {
        const {subjectId}=req.body;

        const subject= await Subject.findById(subjectId);
        if(!subject){
            return res.status(404).json({
                success:false,
                error:'Subject not found'
            })
        }

        const question= new Question(req.body);
        await question.save();
        await subject.incrementQuestionCount();
        res.status(201).json({
            success:true,
            data:question
        })
    } catch (error) {
        console.error('❌ createQuestion error:', error);
        if(error.name==='ValidationError'){
            const messages= Object.values(error.errors).map(err=>err.message);
            return res.status(400).json({
                success:false,
                error:'Validation failed',
                messages
            })
        }
        res.status(500).json({
            success:false,
            error:'Failed to create question',
            message:error.message
        })
        

    }
}

const updateQuestion = async(req,res)=>{
    try {
        const question= await Question.findByIdAndUpdate(
            req.params.id,
            req.body,
            {
                new:true,
                runValidators:true
            }
            )
            if(!question){
                return res.status(404).json({
                    success:false,
                    error:'Quesiton not found'
                })
            }
            res.status(200).json({
                success:true,
                data:question
            })
    } catch (error) {
        console.error('❌ updateQuestion error:', error);
        res.status(500).json({
            success:false,
            error:'Failed to update question',
            message:error.message
        })

    }
}

const deleteQuestion=async(req,res)=>{
    try {
        const question=await Question.findById(req.params.id);
         if(!question){
                return res.status(404).json({
                    success:false,
                    error:'Quesiton not found'
                })
            }
            await Question.findByIdAndDelete(req.params.id);
            const subject=await Subject.findById(question.subjectId);
            if(subject){
                await subject.decrementQuestionCount();
            }
            res.status(200).json({
                success:true,
                message:'Question Deleted'
            })
    } catch (error) {
            console.error('❌ deleteQuestion error:', error);
            res.status(500).json({
                success:false,
                error:'Failed to delete question',
                message:error.message
            })
    }
}

const updateQuestionReview = async (req, res) => {
  try {
    let { rating, isCorrect } = req.body; // rating: 1, 2, 3, or 4

    if (![1, 2, 3, 4].includes(rating)) {
      return res.status(400).json({ success: false, error: 'Invalid rating. Use 1, 2, 3, or 4.' });
    }

    const question = await Question.findById(req.params.id);
    if (!question) {
      return res.status(404).json({ success: false, error: 'Question not found' });
    }
    // If a graded question (MCQ/True-False) was answered wrong, force rating to 1 (Again)
    // Flashcards keep their self-rated value so "Hard" stays a valid rating
    if (isCorrect === false && question.type !== 'flashcard') {
      rating = 1;
    }

    // 1. Update correct/incorrect counts (for stats)
    //    Use the actual graded result when provided, else fall back to rating
    const wasCorrect = typeof isCorrect === 'boolean' ? isCorrect : rating >= 3;
    if (wasCorrect) {
      question.correctCount += 1;
    } else {
      question.incorrectCount += 1;
    }

    // 2. Calculate next review using the SM-2 algorithm
    const srsData = calculateNextReview(question, rating);
    
    // 3. Apply the new data
    question.interval = srsData.interval;
    question.easeFactor = srsData.easeFactor;
    question.repetition = srsData.repetition;
    question.dueDate = srsData.dueDate;
    question.lastReviewed = srsData.lastReviewed;

    await question.save();

    res.status(200).json({
      success: true,
      data: question,
    });
  } catch (error) {
    console.error('❌ updateQuestionReview error:', error);
    res.status(500).json({ success: false, error: 'Failed to update review' });
  }
};
const getQuizQuestions = async (req, res) => {
  try {
    const { subjectId, count = 10 } = req.query;

    if (!subjectId) {
      return res.status(400).json({ success: false, error: 'subjectId is required' });
    }

    const now = new Date();

    // ✅ THE SMART QUIZ FETCHER
    const questions = await Question.aggregate([
      // 1. Match only questions for this subject that are DUE
      {
        $match: {
          subjectId: new mongoose.Types.ObjectId(subjectId),
          dueDate: { $lte: now }
        }
      },
      // 2. Calculate the mastery percentage on the fly
      {
        $addFields: {
          masteryScore: {
            $cond: [
              { $eq: [{ $add: ["$correctCount", "$incorrectCount"] }, 0] },
              0, // If never answered, mastery is 0
              {
                $multiply: [
                  { $divide: ["$correctCount", { $add: ["$correctCount", "$incorrectCount"] }] },
                  100
                ]
              }
            ]
          }
        }
      },
      // 3. Sort by lowest mastery first, THEN by the most overdue date
      { 
        $sort: { 
          masteryScore: 1, 
          dueDate: 1 
        } 
      },
      // 4. Limit to the requested count
      { $limit: parseInt(count) }
    ]);

    // If there are no due questions, fallback to random (or all questions)
    if (questions.length === 0) {
       const fallbackQuestions = await Question.find({ 
         subjectId: new mongoose.Types.ObjectId(subjectId) 
       })
       .sort({ dueDate: 1 }) // Just sort by date
       .limit(parseInt(count));
       
       return res.status(200).json({ success: true, count: fallbackQuestions.length, data: fallbackQuestions });
    }

    res.status(200).json({
      success: true,
      count: questions.length,
      data: questions,
    });
  } catch (error) {
    console.error('❌ getQuizQuestions error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch quiz questions' });
  }
};

const bulkCreateQuestions=async(req,res)=>{
    try {
        const {subjectId,rawText}=req.body;
        const subject=await Subject.findById(subjectId);
        if(!subject){
            return res.status(404).json({
                success:false,
                error:'Subject not found'
            })
        }
        const questionsToInsert=parseBulkText(rawText,subjectId);
        if(questionsToInsert.length===0){
            return res.status(400).json({
                success:false,
                error:'No valid questions found. Please check your input format.'
            })
        }
        if(questionsToInsert.length>100){
            return res.status(400).json({
                success:false,
                error:'Maximum 100 questions allowed per bulk add'
            });
        }
        const createdQuestions=await Question.insertMany(questionsToInsert,{
            runValidator:true,
        })
        await subject.incrementQuestionCountBy(createdQuestions.length)
        res.status(201).json({
            success:true,
            message:`Successfully added ${createdQuestions.length} questions`
        })
    } catch (error) {
        console.error('❌ bulkCreateQuestions error:', error);
        res.status(500).json({
            success:false,
            error:'Failed to add questions',
            message:error.message
        })
    }
}
const getDailyQuizQuestions = async (req, res) => {
  try {
    const now = new Date();
    const count = req.query.count || 20; // Default 20 for daily quiz

    const questions = await Question.aggregate([
      // 1. Get ALL due questions across ALL subjects
      { $match: { dueDate: { $lte: now } } },
      // 2. Calculate mastery
      {
        $addFields: {
          masteryScore: {
            $cond: [
              { $eq: [{ $add: ["$correctCount", "$incorrectCount"] }, 0] },
              0,
              { $multiply: [{ $divide: ["$correctCount", { $add: ["$correctCount", "$incorrectCount"] }] }, 100] }
            ]
          }
        }
      },
      // 3. Sort by lowest mastery and oldest due date
      { $sort: { masteryScore: 1, dueDate: 1 } },
      { $limit: parseInt(count) }
    ]);

    // If no due questions, fallback to any random questions
    if (questions.length === 0) {
       const fallback = await Question.aggregate([
         { $sample: { size: parseInt(count) } }
       ]);
       return res.status(200).json({ success: true, count: fallback.length, data: fallback });
    }

    res.status(200).json({
      success: true,
      count: questions.length,
      data: questions,
    });
  } catch (error) {
    console.error('❌ getDailyQuizQuestions error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch daily quiz' });
  }
};


module.exports={
    getQuestions,
    getQuestionById,
    createQuestion,
    updateQuestion,
    deleteQuestion,
    updateQuestionReview,
    getQuizQuestions,
    bulkCreateQuestions,
    getDailyQuizQuestions
}