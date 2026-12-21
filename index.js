require('dotenv').config();
const express=require('express');
const mongoose=require('mongoose')
const cors=require('cors');
const connectDB=require('./config/db');
const User = require('./models/User');
const AuthSession = require('./models/AuthSession');
const ReviewHistory = require('./models/ReviewHistory');
const protect = require('./middleware/auth');

// ============================================================
// CONNECT TO MONGODB
// ============================================================

const app=express();
// ============================================================
// MIDDLEWARE
// ============================================================
app.use(cors());
app.use(express.json());

app.get('/',(req,res)=>{
    res.json({
        message: '🚀 CS Revision API',
        status: 'running',
        timestamp: new Date().toISOString()
    })
});
app.use(
  '/api/auth',
  require('./routes/auth')
);

app.use(
  '/api/subjects',
  protect,
  require('./routes/subjects')
);

app.use(
  '/api/questions',
  protect,
  require('./routes/questions')
);

app.use(
  '/api',
  protect,
  require('./routes/misc')
);
// ============================================================
// ERROR HANDLING MIDDLEWARE
// ============================================================
app.use((err,req,res,next)=>{
    console.error(err.stack);
    res.status(500).json({
        error:'Something went wrong!'
    })
})
// ============================================================
// START SERVER
// ============================================================
const PORT=process.env.PORT || 5000;
const startServer=async()=>{
    try{
        if(
            !process.env.JWT_SECRET ||
            Buffer.byteLength(process.env.JWT_SECRET,'utf8')<32
        ){
            throw new Error('A strong JWT_SECRET is required')
        }
        if (
  !process.env.JWT_REFRESH_SECRET ||
  Buffer.byteLength(
    process.env.JWT_REFRESH_SECRET,
    'utf8'
  ) < 32 ||
  process.env.JWT_REFRESH_SECRET === process.env.JWT_SECRET
) {
  throw new Error(
    'A separate strong JWT_REFRESH_SECRET is required'
  );
}
        await connectDB()
        await User.init();
        await AuthSession.init();
        await ReviewHistory.init();
        await ReviewHistory.createIndexes();
        app.listen(PORT,'0.0.0.0',()=>{
            console.log(`Server running on port ${PORT}`)
        })
    }catch(error){
    console.error('Server startup failed:', error.message);
    process.exit(1)
    }
}
startServer();