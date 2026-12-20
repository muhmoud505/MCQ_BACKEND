const Question = require('../models/Question');
const Subject = require('../models/Subject');;
const mongoose=require('mongoose');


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

    // 2. Calculate Study Streak
    // Get unique dates (YYYY-MM-DD) when questions were reviewed, sorted descending
    const reviewedDates = await Question.aggregate([
     {
  $match: {
    userId,
    lastReviewed: { $ne: null },
  },
},
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$lastReviewed' } },
        },
      },
      { $sort: { _id: -1 } }, // Newest dates first
    ]);

    let streak = 0;
    if (reviewedDates.length > 0) {
      const today = new Date();
      today.setHours(0, 0, 0, 0); // Normalize to midnight
      
      let checkDate = new Date(today);
      
      // If they didn't study today, check if they studied yesterday
      const todayStr = checkDate.toISOString().split('T')[0];
      const latestReviewStr = reviewedDates[0]._id;

      if (latestReviewStr !== todayStr) {
        // Not studied today? Move checkDate to yesterday to see if streak is still alive
        checkDate.setDate(checkDate.getDate() - 1);
      }

      for (const record of reviewedDates) {
        const recordDateStr = record._id;
        const checkDateStr = checkDate.toISOString().split('T')[0];

        if (recordDateStr === checkDateStr) {
          // They studied on this day! Increment streak and move back one day.
          streak++;
          checkDate.setDate(checkDate.getDate() - 1);
        } else if (recordDateStr < checkDateStr) {
          // There's a gap. Streak is broken.
          break;
        }
      }
    }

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
        streak, // ✅ Real streak calculation
      },
    });
  } catch (error) {
    console.error('❌ getStats error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

module.exports = {
    getStats,
    searchQuestions
}
