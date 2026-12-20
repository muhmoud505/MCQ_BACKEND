const Subject=require('../models/Subject');
const Question=require('../models/Question');

const getSubjects= async (req,res)=>{
    try{
        const subjects = await Subject.find({
  userId: req.user._id,
}).sort({ createdAt: -1 });
        res.status(200).json(
            {
                success:true,
                count:subjects.length,
                data:subjects
            }
        );                                                                 
    }
    catch(error){
        console.error('❌ getSubjects error:', error);
        res.status(500).json({
            success:false,
            error:'Failed to fetch subjects',
            message:error.message
        })
    }
}

const getSubjectById= async (req,res)=>{
    try {
        const subject = await Subject.findOne({
  _id: req.params.id,
  userId: req.user._id,
});
        if(!subject){
            return res.status(404).json({
                success:false,
                error:'Subject not found'
            })
        }
        res.status(200).json({
            success:true,
            data:subject
        })
    } catch (error) {
        console.error('❌ getSubjectById error:', error);
        res.status(500).json({
            success:false,
            error:'Failed to fetch subject',
            message:error.message
        })
    }
};

const createSubject = async (req, res) => {
  try {
    const { name, description, icon } = req.body;

    if (
      typeof name !== 'string' ||
      !name.trim()
    ) {
      return res.status(400).json({
        success: false,
        error: 'Subject name is required',
      });
    }

    const existing = await Subject.findOne({
      name: name.trim(),
      userId: req.user._id,
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        error: 'Subject with this name already exists',
      });
    }

    const subject = await Subject.create({
      name: name.trim(),
      description,
      icon,
      userId: req.user._id,
    });

    return res.status(201).json({
      success: true,
      data: subject,
    });

  } catch (error) {
    console.error('createSubject error:', error.name);

    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        messages: Object.values(error.errors)
          .map((err) => err.message),
      });
    }

    return res.status(500).json({
      success: false,
      error: 'Failed to create subject',
    });
  }
};


const updateSubject= async(req,res)=>{
    try {
        const {name,description,icon}=req.body;
        const existing = await Subject.findOne({
          userId: req.user._id,
          name: name.trim(),
          _id: { $ne: req.params.id },
        });
        if (existing) {
          return res.status(409).json({ success: false, error: 'Subject with this name already exists' });
        }

        const subject = await Subject.findOneAndUpdate(
  {
    _id: req.params.id,
    userId: req.user._id,
  },
  {
    $set: {
      name,
      description,
      icon,
    },
  },
  {
    new: true,
    runValidators: true,
  }
);
    if(!subject){
        return res.status(404).json({
            success:false,
            error:'Subject not found'
        })
    }
    res.status(200).json({
        success:true,
        data:subject
    })
    } catch (error) {
        console.error('❌ updateSubject error:', error);
        res.status(500).json({
            success:false,
            error:'Failed to update subject',
            message:error.message
        })
    }
}

const deleteSubject= async(req,res)=>{
    try {
        const subject = await Subject.findOne({
  _id: req.params.id,
  userId: req.user._id,
});
        if(!subject){
            return res.status(404).json({
                success:false,
                error:'Subject not found'
            })
        }
        const deletedQuestions = await Question.deleteMany({
  subjectId: subject._id,
  userId: req.user._id,
});

        await Subject.deleteOne({
  _id: subject._id,
  userId: req.user._id,
});
        res.status(200).json({
            success:true,
            message:'Subject Deleted',
            deletedQuestions:deletedQuestions.deletedCount
        })
    } catch (error) {
        console.error('❌ deleteSubject error:', error);
        res.status(500).json({
            success:false,
            error:'Failed to delete subject',
            message:error.message
        })
    }
}

module.exports={
    getSubjects,
    getSubjectById,
    createSubject,
    updateSubject,
    deleteSubject
}
