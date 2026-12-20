const ALLOWED_QUESTION_FIELDS = [
  'question',
  'answer',
  'explanation',
  'difficulty',
  'type',
  'options',
  'correctOptionIndex',
  'correctBoolean',
  'codeSnippet',
  'codeLanguage',
];

const pickQuestionFields=(body)=>{
    const result={};
    for (const field of ALLOWED_QUESTION_FIELDS){
        if(Object.prototype.hasOwnProperty.call(body,field)){
            result[field]=body[field]
        }
    }
    return result;
}
module.exports=pickQuestionFields;