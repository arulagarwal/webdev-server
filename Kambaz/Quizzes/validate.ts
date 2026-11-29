import {
  QUIZ_TYPES,
  ASSIGNMENT_GROUPS,
  SHOW_CORRECT_ANSWERS,
  QUESTION_TYPES,
} from "./schema";

const DATE_LABELS = {
  dueDate: "The due date",
  availableDate: "The Available date",
  untilDate: "The Until date",
};

const isBlank = (value) => typeof value !== "string" || value.trim() === "";

const isValidDate = (value) =>
  value === null || !Number.isNaN(new Date(value).getTime());

export function validateQuizDetails(updates, current) {
  if ("title" in updates && isBlank(updates.title)) {
    return "The title can't be blank";
  }
  if (
    "timeLimit" in updates &&
    !(typeof updates.timeLimit === "number" && updates.timeLimit >= 0)
  ) {
    return "The time limit must be 0 or more minutes";
  }
  if (
    "howManyAttempts" in updates &&
    !(Number.isInteger(updates.howManyAttempts) && updates.howManyAttempts >= 1)
  ) {
    return "How Many Attempts must be 1 or more";
  }
  if ("quizType" in updates && !QUIZ_TYPES.includes(updates.quizType)) {
    return "Unknown quiz type";
  }
  if (
    "assignmentGroup" in updates &&
    !ASSIGNMENT_GROUPS.includes(updates.assignmentGroup)
  ) {
    return "Unknown assignment group";
  }
  if (
    "showCorrectAnswers" in updates &&
    !SHOW_CORRECT_ANSWERS.includes(updates.showCorrectAnswers)
  ) {
    return "Unknown Show Correct Answers setting";
  }
  for (const field of Object.keys(DATE_LABELS)) {
    if (field in updates && !isValidDate(updates[field])) {
      return `${DATE_LABELS[field]} isn't a valid date`;
    }
  }
  const available =
    "availableDate" in updates ? updates.availableDate : current.availableDate;
  const until = "untilDate" in updates ? updates.untilDate : current.untilDate;
  if (available && until && new Date(available) > new Date(until)) {
    return "The Available date can't be after the Until date";
  }
  return null;
}

export function validateQuestions(questions) {
  if (!Array.isArray(questions)) {
    return "Questions must be a list";
  }
  const ids = new Set();
  for (const [index, question] of questions.entries()) {
    const label = `Question ${index + 1}`;
    if (!question || typeof question !== "object") {
      return `${label} isn't a question`;
    }
    if (!QUESTION_TYPES.includes(question.type)) {
      return `${label} has an unknown type`;
    }
    if (isBlank(question.title)) {
      return `${label} needs a title`;
    }
    if (
      typeof question.points !== "number" ||
      !Number.isFinite(question.points) ||
      question.points < 0
    ) {
      return `${label} needs points of 0 or more`;
    }
    if (question._id !== undefined) {
      if (ids.has(question._id)) {
        return `${label} has the same id as another question`;
      }
      ids.add(question._id);
    }
    if (question.type === "MULTIPLE_CHOICE") {
      const choices = Array.isArray(question.choices) ? question.choices : [];
      if (choices.length < 2) {
        return `${label} needs at least 2 choices`;
      }
      if (choices.some((choice) => isBlank(choice?.text))) {
        return `${label} has a blank choice`;
      }
      if (choices.filter((choice) => choice?.correct === true).length !== 1) {
        return `${label} needs exactly one correct choice`;
      }
    }
    if (
      question.type === "TRUE_FALSE" &&
      typeof question.correctAnswer !== "boolean"
    ) {
      return `${label} needs a true or false answer`;
    }
    if (question.type === "FILL_IN_BLANK") {
      const answers = Array.isArray(question.possibleAnswers)
        ? question.possibleAnswers
        : [];
      if (answers.length < 1) {
        return `${label} needs at least one possible answer`;
      }
      if (answers.some((answer) => isBlank(answer))) {
        return `${label} has a blank possible answer`;
      }
    }
  }
  return null;
}
