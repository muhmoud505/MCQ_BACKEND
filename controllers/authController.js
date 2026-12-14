const bcrypt=require('bcryptjs');
const User=require('../models/User');
const AuthSession = require('../models/AuthSession');

const {
  createSession,
  generateTokenPair,
  verifyRefreshToken,
} = require('../utils/sessionTokens');

const dummyHash=bcrypt.hashSync('dummy-login-password',12);

const getPublicUser=(user)=>({
    _id:user._id,
    name:user.name,
    email:user.email,
    createdAt:user.createdAt,
});


const register=async(req,res)=>{
    try{
        const {name,email,password}=req.body;
        const passwordHash=await bcrypt.hash(password,12);
        const user= await User.create({
            name,
            email,
            passwordHash
        });

        const tokens = await createSession(user._id);
        return res.status(201).json({
            success:true,
            message:'Account created successfully',
            data: {
             user: getPublicUser(user),
            ...tokens,
},
        })
    }catch(error){
        if(error.code===11000){
            return res.status(409).json({
                success:false,
                message:'Email is already registered'
            })
        }
        console.error('Registration failed:',error.name);
        return res.status(500).json({
            success:false,
            message:'Failed to register user'
        })
    }
}

const login=async(req,res)=>{
    try{
        const {email,password}=req.body;
        const user=await User.findOne({email}).select('+passwordHash');
        const passwordHash=user?user.passwordHash:dummyHash;
        const isPasswordValid=await bcrypt.compare(password,passwordHash);
        if(!user || !isPasswordValid){
            return res.status(401).json({
                success:false,
                message:'Invalid email or password'
            })
        }
            const tokens = await createSession(user._id);     
           return res.status(200).json({
            success:true,
            message:'Login successful',
            data: {
                user: getPublicUser(user),
                ...tokens,
},
        });
    }catch(error){
        console.error('Login failed:',error.name);
        return res.status(500).json({
            success:false,
            message:'Failed to login user'
        })
    }
}


const getMe=async(req,res)=>{
    return res.status(200).json({
        success:true,
        data:{
            user:getPublicUser(req.user)
        }
    });
}

const refresh = async (req,res)=>{
    const {refreshToken}=req.body;
    let decoded;
    try{
        decoded=verifyRefreshToken(refreshToken);
    }catch(error){
        return res.status(401).json({
            success:false,
            error:'Invalid or expired refresh token'
        })
    }
    try{
        const userExists=await User.exists({
            _id:decoded.sub
        })
        if(!userExists){
            return res.status(401).json({
                success:false,
                error:'User no longer exists'
            })
        }
        const sessionFilter={
            _id:decoded.sid,
            userId:decoded.sub,
            revokedAt:null,
            expiresAt:{
                $gt:new Date()
            }
        }
        const session= await AuthSession.findOneAndUpdate(
            {
                ...sessionFilter,
                rotation:decoded.rotation
            },
            {
                $inc:{rotation:1},
                $set:{
                    lastUsedAt:new Date(),
                }
            },
            {
                new:true
            }
        )
        if(!session){
            await AuthSession.updateOne({
                ...sessionFilter,
                rotation:{$gt:decoded.rotation}
            }
            ,{
                $set:{revokedAt:new Date()}
            }
        )
        return res.status(401).json({
            success:false,
            error:'Session is invalid. Please log in again'
        })
        }
        const tokens= generateTokenPair(session)
        return res.status(200).json({
            success:true,
            data:tokens,
        })
    }catch(error){
        console.error('Token refresh failed:', error.name);

    return res.status(500).json({
      success: false,
      error: 'Failed to refresh session',
    });
    }

} 
const logout=async(req,res)=>{
    const {refreshToken}=req.body;
    let decoded;
    try{
        decoded=verifyRefreshToken(refreshToken);
    }catch(error){
        return res.status(401).json({
            success:false,
            error:'Invalid or expired refresh token'
        })
    }
    try{
        await AuthSession.updateOne({
            _id:decoded.sid,
            userId:decoded.sub,
            revokedAt:null,
        },
        {
            $set:{
                revokedAt:new Date(),
            }
        }
    );
    return res.status(200).json({
        success:true,
        message:'Logged out successfully'
    })
    }catch(error){
        console.error('Logout failed:', error.name);

    return res.status(500).json({
      success: false,
      error: 'Failed to logout',
    });
    }
}
module.exports={
    register,
    login,
    getMe,
    refresh,
    logout
}