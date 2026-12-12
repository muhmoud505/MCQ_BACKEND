const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const AuthSession = require('../models/AuthSession');
const generateToken = require('./generateToken');
const SESSION_DURATION=30*24*60*60*1000;

const generateRefreshToken=(session)=>{
    return jwt.sign(
        {
            sid:session._id.toString(),
            rotation:session.rotation,
            exp:Math.floor(session.expiresAt.getTime()/1000),
        },
        process.env.JWT_REFRESH_SECRET,
        {
             subject: session.userId.toString(),
             algorithm: 'HS256',
             issuer: 'devcs-revision-api',
             audience: 'devcs-revision-refresh',
        }
    )
}

const generateTokenPair=(session)=>{
    return{
        accessToken:generateToken(
            session.userId,
            session._id
        ),
        refreshToken:generateRefreshToken(session)
}
}
const createSession=async(userId)=>{
    const session=await AuthSession.create({
        userId,
        rotation:0,
        expiresAt:new Date(Date.now()+ SESSION_DURATION),
    })
    return generateTokenPair(session)
}

const verifyRefreshToken=(token)=>{
    const decoded=jwt.verify(
        token,
        process.env.JWT_REFRESH_SECRET,
        {
            algorithms: ['HS256'],
            issuer: 'devcs-revision-api',
            audience: 'devcs-revision-refresh',
        }
    )
     if (
    !decoded ||
    typeof decoded !== 'object' ||
    typeof decoded.sub !== 'string' ||
    typeof decoded.sid !== 'string' ||
    !mongoose.isObjectIdOrHexString(decoded.sub) ||
    !mongoose.isObjectIdOrHexString(decoded.sid) ||
    !Number.isSafeInteger(decoded.rotation) ||
    decoded.rotation < 0 ||
    typeof decoded.exp !== 'number'
  ) {
    throw new Error('Invalid refresh token claims');
  }
   return decoded;
}

module.exports = {
  createSession,
  generateTokenPair,
  verifyRefreshToken,
};