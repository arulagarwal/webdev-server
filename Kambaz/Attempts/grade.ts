const normalize = (text) => String(text ?? "").trim().toLowerCase();
export function answerKey(question) {
  switch (question.type) {
    case "MULTIPLE_CHOICE":
      return (question.choices ?? [])
        .filter((choice) => choice.correct)
        .map((choice) => choice._id);
    case "TRUE_FALSE":
      return [String(question.correctAnswer)];
    case "FILL_IN_BLANK":
      return [...(question.possibleAnswers ?? [])];
    default:
      return [];
  }
}
export function isCorrect(question, answer) {
  const given = String(answer ?? "");
  if (question.type === "FILL_IN_BLANK") {
    if (given.trim() === "") {
      return false;
    }
    return answerKey(question).some(
      (possible) => normalize(possible) === normalize(given)
    );
  }
  return answerKey(question).includes(given);
}
export function gradeAnswers(questions = [], answers = []) {
  const given = new Map(
    answers.map((entry) => [entry.question, String(entry.answer ?? "")])
  );
  const results = questions.map((question) => {
    const correct = isCorrect(question, given.get(question._id) ?? "");
    return {
      question: question._id,
      correct,
      points: correct ? question.points || 0 : 0,
    };
  });
  const score = results.reduce((sum, result) => sum + result.points, 0);
  const total = questions.reduce(
    (sum, question) => sum + (question.points || 0),
    0
  );
  return { results, score, total };
}
export function correctAnswersFor(questions = []) {
  const map = {};
  for (const question of questions) {
    map[question._id] = answerKey(question);
  }
  return map;
}
const shuffled = (items) => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};
export function toStudentQuestions(questions = [], shuffle = false) {
  return questions.map((question) => {
    const { correctAnswer, possibleAnswers, choices = [], ...rest } = question;
    const studentChoices = choices.map(({ _id, text }) => ({ _id, text }));
    return {
      ...rest,
      choices:
        shuffle && question.type === "MULTIPLE_CHOICE"
          ? shuffled(studentChoices)
          : studentChoices,
    };
  });
}
export function canShowCorrectAnswers(quiz, now = new Date()) {
  switch (quiz.showCorrectAnswers) {
    case "NEVER":
      return false;
    case "AFTER_DUE_DATE":
      return !quiz.dueDate || now >= new Date(quiz.dueDate);
    default:
      return true;
  }
}