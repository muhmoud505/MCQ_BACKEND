const parseBulkText = (rawText, subjectId) => {
  if (typeof rawText !== 'string') return [];

  const blocks = rawText
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter((b) => b !== '');

  const parsedQuestions = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l !== '');

    let questionText = '';
    let answerText = '';
    let options = [];
    let type = 'flashcard';

    for (const line of lines) {
      if (line.startsWith('>')) {
        answerText = line.substring(1).trim();
      } else if (line.startsWith('-')) {
        options.push(line.substring(1).trim());
        type = 'multiple_choice';
      } else if (!questionText) {
        questionText = line;
      } else {
        questionText += ' ' + line;
      }
    }

    if (type !== 'multiple_choice' && ['true', 'false'].includes(answerText.toLowerCase())) {
      type = 'true_false';
    }

    if (!questionText || !answerText || questionText.length > 500 || answerText.length > 1000) continue;

    const questionObj = {
      subjectId,
      question: questionText,
      answer: answerText,
      type,
      difficulty: 'medium',
    };

   if (type === 'multiple_choice') {
  if (options.length < 2 || options.length > 6 ||
      options.some((option) => !option || option.length > 1000) ||
      new Set(options.map((option) => option.toLowerCase())).size !== options.length) {
    continue;
  }

  const correctIndex = options.findIndex(
    (opt) =>
      opt.trim().toLowerCase() ===
      answerText.trim().toLowerCase()
  );

  if (correctIndex === -1) {
    continue;
  }

  questionObj.options = options;
  questionObj.correctOptionIndex = correctIndex;
  questionObj.answer = options[correctIndex];
}

    if (type === 'true_false') {
      questionObj.correctBoolean = answerText.toLowerCase() === 'true';
    }

    parsedQuestions.push(questionObj);
  }

  return parsedQuestions;
};

module.exports = parseBulkText;
