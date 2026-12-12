const express=require('express');
const {rateLimit}=require('express-rate-limit');

const {
  register,
  login,
  getMe,
    refresh,
  logout,
} = require('../controllers/authController');

const {
  registerRules,
  loginRules,
  refreshRules,
} = require('../validators/authValidator');


const validate = require('../middleware/validate');
const protect = require('../middleware/auth');

const router=express.Router();
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
const authLimiter=rateLimit({
  windowMs: 15 * 60 * 1000,
    max:20,
    standardHeaders:true,
  legacyHeaders:false,
    message:{
        success:false,
        error:'Too many attempts. Please try again later'
    }
})
const sessionLimiter=rateLimit({
    windowMs:15*60*1000,
    max:60,
    standardHeaders:true,
    legacyHeaders:false,
    message:{
        success:false,
        error:'Too many session requests'
    }
})
router.post(
    '/register',
    authLimiter,
    registerRules(),
    validate,
    register
)

router.post(
    '/login',
    authLimiter,
    loginRules(),
    validate,
    login
)

router.get(
    '/me',
    protect,
    getMe
)
router.post(
  '/refresh',
  sessionLimiter,
  refreshRules(),
  validate,
  refresh
);

router.post(
  '/logout',
  sessionLimiter,
  refreshRules(),
  validate,
  logout
);

module.exports=router;