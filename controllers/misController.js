const Question = require('../models/Question');
const Subject = require('../models/Subject');
const ReviewHistory = require('../models/ReviewHistory');
const { summarizeStudyActivity } = require('../utils/studyActivity');


const searchQuestions=async (req,res)=>{
    try {
      const { q } = req.query;

if (
  typeof q !== 'string' ||
  q.trim().length < 3 ||
  q.trim().length > 100
) {
  return res.status(400).json({
    success: false,
    error: 'Search query must contain 3–100 characters',
  });
}

const escapedQuery = q.trim().replace(
  /[.*+?^${}()|[\]\\]/g,
  '\\$&'
);

const regex = new RegExp(escapedQuery, 'i');
        const questions = await Question.find({
  userId: req.user._id,

  $or: [
    { question: regex },
    { answer: regex },
    { explanation: regex },
  ],
})
  .populate({
    path: 'subjectId',
    select: 'name icon',
    match: {
      userId: req.user._id,
    },
  })
  .limit(20);
        
        res.status(200).json({
            success:true,
            count:questions.length,
            data:questions
        });
    } catch (error) {
        
        console.error('❌ searchQuestions error:', error);
        res.status(500).json({
            success:false,
            error:'Search failed'
        });
    }
};

const getStats = async (req, res) => {
  try {
    const userId = req.user._id;
    const totalSubjects = await Subject.countDocuments(
      {
        userId,
      }
    );
    const totalQuestions = await Question.countDocuments({
      userId
    });

    // 1. Calculate Overall Stats
   const overallStats = await Question.aggregate([
  {
    $match: { userId },
  },
  {
    $group: {
      _id: null,
      totalCorrect: { $sum: '$correctCount' },
      totalIncorrect: { $sum: '$incorrectCount' },
    },
  },
]);

    let overallMastery = 0;
    let masteredQuestions = 0;

    if (overallStats && overallStats.length > 0) {
      const { totalCorrect = 0, totalIncorrect = 0 } = overallStats[0];
      const totalAttempts = totalCorrect + totalIncorrect;
      if (totalAttempts > 0) {
        overallMastery = Math.round((totalCorrect / totalAttempts) * 100);
      }
    }

    masteredQuestions = await Question.countDocuments({userId,
      $expr: { $gt: ['$correctCount', '$incorrectCount'] },
    });

    // 2. Use durable review history instead of overwritten timestamps.
    const history = await ReviewHistory.aggregate([
      { $match: { userId } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$reviewedAt', timezone: 'UTC' } },
          reviewCount: { $sum: { $cond: [{ $eq: ['$kind', 'review'] }, 1, 0] } },
          hasLegacy: { $max: { $cond: [{ $eq: ['$kind', 'legacy'] }, 1, 0] } },
        },
      },
    ]);

    // Until old questions are reviewed again, their lastReviewed dates
    // still count as evidence of study, without invented attempt counts.
    const legacyDates = await Question.aggregate([
      { $match: { userId, lastReviewed: { $type: 'date' } } },
      { $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$lastReviewed', timezone: 'UTC' } },
      } },
    ]);

    const { streak, weeklyActivity } = summarizeStudyActivity(history, legacyDates);

    // 3. Subject Breakdown (Safe approach)
const subjects = await Subject.find({
  userId,
});    const subjectStats = await Promise.all(
      subjects.map(async (subject) => {
        const stats = await Question.aggregate([
        {
  $match: {
    userId,
    subjectId: subject._id,
  },
},
          {
            $group: {
              _id: null,
              totalCorrect: { $sum: '$correctCount' },
              totalIncorrect: { $sum: '$incorrectCount' },
              questionCount: { $sum: 1 },
            },
          },
        ]);

        let mastery = 0;
        let questionCount = 0;

        if (stats.length > 0) {
          const { totalCorrect = 0, totalIncorrect = 0 } = stats[0];
          const attempts = totalCorrect + totalIncorrect;
          questionCount = stats[0].questionCount || 0;
          if (attempts > 0) {
            mastery = Math.round((totalCorrect / attempts) * 100);
          }
        }

        return {
          subjectId: subject._id,
          name: subject.name,
          icon: subject.icon,
          questionCount,
          mastery,
        };
      })
    );

    res.status(200).json({
      success: true,
      data: {
        totalSubjects,
        totalQuestions,
        masteredQuestions,
        overallMastery,
        subjectStats,
        streak,
        weeklyActivity,
      },
    });
  } catch (error) {
    console.error('❌ getStats error:', error);
    res.status(500).json({ success: false, error: 'Failed to load statistics' });
  }
};

module.exports = {
    getStats,
    searchQuestions
}
