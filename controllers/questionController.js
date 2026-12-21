const  mongoose = require('mongoose');
const Question=require('../models/Question');
const Subject=require('../models/Subject');
const ReviewHistory = require('../models/ReviewHistory');
const { isReviewId, withReviewIds } = require('../utils/reviewAttempt');
const parseBulkText=require('../utils/parseBulkText');
const { calculateNextReview } = require('../utils/srs');
const pickQuestionFields = require(
  '../utils/questionFields'
);

const getQuestions=async(req,res)=>{
    try {
        const {subjectId,page=1,limit=20}=req.query;
        
        const filter = {
  userId: req.user._id,
};

if (subjectId !== undefined) {
  if (
    typeof subjectId !== 'string' ||
    !mongoose.isObjectIdOrHexString(subjectId)
  ) {
    return res.status(400).json({
      success: false,
      error: 'Invalid subject ID',
    });
  }

  filter.subjectId = subjectId;
}
        const pageNum=Number(page);
        const limitNum=Number(limit);
        const skip=(pageNum-1)*limitNum;
        if (
  !Number.isSafeInteger(pageNum) ||
  pageNum < 1 ||
  !Number.isSafeInteger(limitNum) ||
  limitNum < 1 ||
  limitNum > 100 ||
  !Number.isSafeInteger(skip) ||
  skip > 1000000
) {
  return res.status(400).json({
    success: false,
    error: 'Invalid pagination parameters',
  });
}
        const total= await Question.countDocuments(filter);
        const questions=await Question.find(filter)
        .sort({createdAt:-1, _id:-1})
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
        const question = await Question.findOne({
  _id: req.params.id,
  userId: req.user._id,
});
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
                error:'Subject not found'
            })
        }

        const question = await Question.create({
  ...pickQuestionFields(req.body),
  subjectId: subject._id,
  userId: req.user._id,
});
        await Subject.updateOne(
  {
    _id: subject._id,
    userId: req.user._id,
  },
  {
    $inc: {
      questionCount: 1,
    },
  }
);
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
       const question = await Question.findOneAndUpdate(
  {
    _id: req.params.id,
    userId: req.user._id,
  },
  {
    $set: pickQuestionFields(req.body),
  },
  {
    new: true,
    runValidators: true,
  }
);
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

const deleteQuestion = async (req, res) => {
  try {
    const question = await Question.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!question) {
      return res.status(404).json({
        success: false,
        error: 'Question not found',
      });
    }

    await Subject.updateOne(
      {
        _id: question.subjectId,
        userId: req.user._id,
        questionCount: { $gt: 0 },
      },
      {
        $inc: {
          questionCount: -1,
        },
      }
    );

    return res.status(200).json({
      success: true,
      message: 'Question deleted',
    });

  } catch (error) {
    console.error('deleteQuestion error:', error.name);

    return res.status(500).json({
      success: false,
      error: 'Failed to delete question',
    });
  }
};

// Compare the original request, not the normalized SRS rating.
const replayReview = async (filter, questionFilter, requestedRating, requestedIsCorrect, session) => {
  let historyQuery = ReviewHistory.findOne(filter);
  if (session) historyQuery = historyQuery.session(session);
  const history = await historyQuery;
  if (!history) return null;

  if (
    String(history.questionId) !== String(questionFilter._id) ||
    history.requestedRating !== requestedRating ||
    history.requestedIsCorrect !== requestedIsCorrect
  ) {
    return { conflict: true };
  }

  // Return current progress, not an old snapshot that could replace newer data.
  let questionQuery = Question.findOne(questionFilter);
  if (session) questionQuery = questionQuery.session(session);
  return { question: await questionQuery, replayed: true };
};

const sendReviewResult = (res, result) => {
  if (result.conflict) {
    return res.status(409).json({
      success: false, error: 'Review ID already used for a different submission',
    });
  }
  if (!result.question) {
    return res.status(404).json({ success: false, error: 'Question not found' });
  }
  return res.status(200).json({
    success: true, data: result.question, replayed: result.replayed,
  });
};

const updateQuestionReview = async (req, res) => {
  const { rating: requestedRating, isCorrect, reviewId } = req.body;
  if (![1, 2, 3, 4].includes(requestedRating)) {
    return res.status(400).json({ success: false, error: 'Invalid rating' });
  }
  if (!isReviewId(reviewId)) {
    return res.status(400).json({ success: false, error: 'A valid reviewId is required' });
  }
  if (isCorrect !== undefined && typeof isCorrect !== 'boolean') {
    return res.status(400).json({ success: false, error: 'Invalid isCorrect' });
  }

  const requestedIsCorrect = typeof isCorrect === 'boolean' ? isCorrect : null;
  const reviewFilter = { userId: req.user._id, reviewId };
  const questionFilter = { _id: req.params.id, userId: req.user._id };
  const findReplay = (session) => replayReview(
    reviewFilter, questionFilter, requestedRating, requestedIsCorrect, session
  );

  try {
    // Progress and the unique review record commit or roll back together.
    const result = await mongoose.connection.transaction(async (session) => {
      const replay = await findReplay(session);
      if (replay) return replay;

      const current = await Question.findOne(questionFilter).session(session);
      if (!current) return { question: null };

      const identity = {
        userId: req.user._id,
        questionId: current._id,
        subjectId: current.subjectId,
      };

      // Preserve existing historical evidence before lastReviewed changes.
      if (current.lastReviewed) {
        const recorded = await ReviewHistory.exists({
          userId: identity.userId,
          questionId: identity.questionId,
          reviewedAt: current.lastReviewed,
        }).session(session);
        if (!recorded) {
          await ReviewHistory.create([{
            ...identity,
            reviewedAt: current.lastReviewed,
            kind: 'legacy',
          }], { session });
        }
      }

      const rating = isCorrect === false && current.type !== 'flashcard'
        ? 1 : requestedRating;
      const wasCorrect = typeof isCorrect === 'boolean' ? isCorrect : rating >= 3;
      if (wasCorrect) current.correctCount += 1;
      else current.incorrectCount += 1;

      const srsData = calculateNextReview(current, rating);
      Object.assign(current, srsData);
      await current.save({ session });

      await ReviewHistory.create([{
        ...identity,
        reviewedAt: current.lastReviewed,
        kind: 'review',
        reviewId,
        requestedRating,
        requestedIsCorrect,
        rating,
        isCorrect: wasCorrect,
      }], { session });

      return { question: current, replayed: false };
    });

    return sendReviewResult(res, result);
  } catch (error) {
    // A simultaneous request may win the unique-index race. The failed
    // transaction has rolled back, so safely read the committed result.
    if (error.code === 11000) {
      try {
        const replay = await findReplay();
        if (replay) return sendReviewResult(res, replay);
      } catch (lookupError) {
        console.error('Review replay lookup failed:', lookupError.name);
      }
    }
    console.error('Review transaction failed:', error.name);
    return res.status(500).json({ success: false, error: 'Failed to update review' });
  }
};

const getQuizQuestions = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const { subjectId, count = 10 } = req.query;
    if (
  typeof subjectId !== 'string' ||
  !mongoose.isObjectIdOrHexString(subjectId)
) {
  return res.status(400).json({
    success: false,
    error: 'Invalid subject ID',
  });
}

const quizCount = Number(count);

if (
  !Number.isSafeInteger(quizCount) ||
  quizCount < 1 ||
  quizCount > 100
) {
  return res.status(400).json({
    success: false,
    error: 'Invalid quiz count',
  });
}

const subject = await Subject.findOne({
  _id: subjectId,
  userId: req.user._id,
});

if (!subject) {
  return res.status(404).json({
    success: false,
    error: 'Subject not found',
  });
}

    if (!subjectId) {
      return res.status(400).json({ success: false, error: 'subjectId is required' });
    }

    const now = new Date();

    // ✅ THE SMART QUIZ FETCHER
    const questions = await Question.aggregate([
      // 1. Match only questions for this subject that are DUE
      {
         $match: {
    userId: req.user._id,
    subjectId: subject._id,
    dueDate: { $lte: now },
  },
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
      { $limit: quizCount }
    ]);

    // If there are no due questions, fallback to random (or all questions)
    if (questions.length === 0) {
       const fallbackQuestions = await Question.find({
  userId: req.user._id,
  subjectId: subject._id,
})
  .sort({ dueDate: 1 })
  .limit(quizCount);
       
       return res.status(200).json({ success: true, count: fallbackQuestions.length, data: withReviewIds(fallbackQuestions) });
    }

    res.status(200).json({
      success: true,
      count: questions.length,
      data: withReviewIds(questions),
    });
  } catch (error) {
    console.error('❌ getQuizQuestions error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch quiz questions' });
  }
};

const bulkCreateQuestions=async(req,res)=>{
    try {
        const {subjectId,rawText}=req.body;
        const subject = await Subject.findOne({
  _id: subjectId,
  userId: req.user._id,
});
        if(!subject){
            return res.status(404).json({
                success:false,
                error:'Subject not found'
            })
        }
        const questionsToInsert = parseBulkText(
  rawText,
  subject._id
).map((question) => ({
  ...question,
  userId: req.user._id,
}));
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
  res.set('Cache-Control', 'no-store');
  try {
    const now = new Date();
const count = Number(req.query.count ?? 20);
    if (
  !Number.isSafeInteger(count) ||
  count < 1 ||
  count > 100
) {
  return res.status(400).json({
    success: false,
    error: 'Invalid quiz count',
  });
}
    const questions = await Question.aggregate([
      // 1. Get ALL due questions across ALL subjects
      {
  $match: {
    userId: req.user._id,
    dueDate: { $lte: now },
  },
},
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
      { $limit: count }
    ]);

    // If no due questions, fallback to any random questions
    if (questions.length === 0) {
      const fallback = await Question.aggregate([
  {
    $match: {
      userId: req.user._id,
    },
  },
  {
    $sample: {
      size: count,
    },
  },
]);
       return res.status(200).json({ success: true, count: fallback.length, data: withReviewIds(fallback) });
    }

    res.status(200).json({
      success: true,
      count: questions.length,
      data: withReviewIds(questions),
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