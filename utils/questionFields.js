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
    // Full question updates must clear type-specific fields left behind
    // by a previous question type.
    if (result.type === 'flashcard') {
      result.options = [];
      result.correctOptionIndex = null;
      result.correctBoolean = null;
    } else if (result.type === 'multiple_choice') {
      result.options = result.options.map((option) => option.trim());
      result.correctBoolean = null;
    } else if (result.type === 'true_false') {
      result.options = [];
      result.correctOptionIndex = null;
    }
    return result;
}
module.exports=pickQuestionFields;