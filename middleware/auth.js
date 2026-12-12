const jwt=require('jsonwebtoken');
const mongoose = require('mongoose');
const User=require('../models/User')
const AuthSession = require('../models/AuthSession');
const protect=async(req,res,next)=>{
    const authHeader=req.headers.authorization;
    const match=authHeader?.match(/^Bearer\s+(\S+)$/i)
    if(!match){
        return res.status(401).json({
            success:false,
            error:'Authentication required'
        })
    }
    const token=match[1];
    let decoded;
    try{
        decoded=jwt.verify(
            token,
            process.env.JWT_SECRET,
            {
                algorithms:['HS256'],
                issuer: 'devcs-revision-api',
                audience: 'devcs-revision-app',
            }
        )
    }catch(error){
        return res.status(401).json({
            success:false,
            error:error.name==='TokenExpiredError'?
            'Token expired':'Invalid token'
        })
    }
    if (
  typeof decoded.sub !== 'string' ||
  !mongoose.isObjectIdOrHexString(decoded.sub) ||
  typeof decoded.sid !== 'string' ||
  !mongoose.isObjectIdOrHexString(decoded.sid) ||
  typeof decoded.exp !== 'number'
) {
  return res.status(401).json({
    success: false,
    error: 'Invalid token',
  });
}
    try{
        const session = await AuthSession.findOne({
  _id: decoded.sid,
  userId: decoded.sub,
  revokedAt: null,
  expiresAt: { $gt: new Date() },
});

if (!session) {
  return res.status(401).json({
    success: false,
    error: 'Session expired or revoked',
  });
}
        const user=await User.findById(decoded.sub);
        if(!user){
            return res.status(401).json({
                success:false,
                error:'User no longer exists'
            })
        }
        req.user = user;
        req.session = session;
       next();

    }catch(error){
        console.error('Authentication lookup failed: ', error.name);
        return res.status(500).json({
            success:false,
            error:'Authentication failed'
        })
    }
}
module.exports=protect