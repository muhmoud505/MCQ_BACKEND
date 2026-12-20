const mongoose=require('mongoose');

const authSessionSchema=new mongoose.Schema({
    userId:{
        type:mongoose.Schema.Types.ObjectId,
        ref:'User',
        required:true,
        index:true
    },
    rotation:{
        type:Number,
        default:0,
        required:true,
    },
    expiresAt:{
        type:Date,
        required:true,
        expires:0,
    },
    revokedAt:{
        type:Date,
        default:null
    },
    lastUsedAt:{
        type:Date,
        default:Date.now,
    }
},
{timestamps:true}
)

module.exports=mongoose.model(
    'AuthSession',
    authSessionSchema
)