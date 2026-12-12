const { body } = require('express-validator');

const emailRule=( ) =>{
    return body('email')
    .isString()
    .withMessage('Email must be a string')
    .bail()
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email')
    .bail()
    .isLength({max: 254})
    .customSanitizer((value) => value.toLowerCase())
};

const passwordRule=(minimumLength)=>{
    return body('password')
    .isString()
    .withMessage('Password must be a string')
    .bail()
    .isLength({ min: minimumLength })
    .withMessage(`Password must contain at least ${minimumLength} characters`)
    .bail()
    .custom((value)=>{
        if(Buffer.byteLength(value,'utf8')> 72){
            throw new Error('Password must not exceed 72 bytes');
        }
        return true;
    })
}
const registerRules= ()=>[
    body('name')
    .isString()
    .withMessage('Name must be a string')
    .bail()
    .trim()
    .isLength({min: 2, max: 100})
    .withMessage('Name must contain  2 to 100 characters '),
    emailRule(),
    passwordRule(15),
];
const loginRules=()=>[
    emailRule(),
    passwordRule(1),
];
const refreshRules=()=>[
    body('refreshToken')
    .isString()
    .withMessage('Refresh token musb be a string')
    .bail()
    .isLength({min:1,max:4096})
    .withMessage('Invalid refresh token length')
]

module.exports={registerRules, loginRules,refreshRules};
