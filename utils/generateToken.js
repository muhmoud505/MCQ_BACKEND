const jwt = require ('jsonwebtoken');

const generateToken = (userId,sessionId) => {
    return jwt.sign(
        {
        sid:sessionId.toString(),
    },
        process.env.JWT_SECRET,
    ),{
        subject:userId.toString(),
        expiresIn:process.env.JWT_EXPIRES_IN || '15m',
        algorithm:'HS256',
        issuer: 'devcs-revision-api',
        audience: 'devcs-revision-app',

    }
}

module.exports = generateToken;