import mongoose from "mongoose";
import { v4 as uuidv4 } from "uuid";

export const QUIZ_TYPES = [
  "GRADED_QUIZ",
  "PRACTICE_QUIZ",
  "GRADED_SURVEY",
  "UNGRADED_SURVEY",
];
export const ASSIGNMENT_GROUPS = ["QUIZZES", "EXAMS", "ASSIGNMENTS", "PROJECT"];
export const SHOW_CORRECT_ANSWERS = ["IMMEDIATELY", "AFTER_DUE_DATE", "NEVER"];
export const QUESTION_TYPES = ["MULTIPLE_CHOICE", "TRUE_FALSE", "FILL_IN_BLANK"];

const choiceSchema = new mongoose.Schema({
  _id: { type: String, default: () => uuidv4() },
  text: { type: String, default: "" },
  correct: { type: Boolean, default: false },
});

const questionSchema = new mongoose.Schema({
  _id: { type: String, default: () => uuidv4() },
  type: { type: String, enum: QUESTION_TYPES, default: "MULTIPLE_CHOICE" },
  title: { type: String, default: "" },
  points: { type: Number, default: 1, min: 0 },
  question: { type: String, default: "" },
  choices: { type: [choiceSchema], default: [] },
  correctAnswer: { type: Boolean, default: true },
  possibleAnswers: { type: [String], default: [] },
});

const quizSchema = new mongoose.Schema(
  {
    _id: String,
    course: { type: String, required: true },
    title: { type: String, default: "Unnamed Quiz" },
    description: { type: String, default: "" },
    quizType: { type: String, enum: QUIZ_TYPES, default: "GRADED_QUIZ" },
    assignmentGroup: {
      type: String,
      enum: ASSIGNMENT_GROUPS,
      default: "QUIZZES",
    },
    shuffleAnswers: { type: Boolean, default: true },
    timeLimit: { type: Number, default: 20, min: 0 },
    multipleAttempts: { type: Boolean, default: false },
    howManyAttempts: { type: Number, default: 1, min: 1 },
    showCorrectAnswers: {
      type: String,
      enum: SHOW_CORRECT_ANSWERS,
      default: "IMMEDIATELY",
    },
    accessCode: { type: String, default: "" },
    oneQuestionAtATime: { type: Boolean, default: true },
    webcamRequired: { type: Boolean, default: false },
    lockQuestionsAfterAnswering: { type: Boolean, default: false },
    dueDate: { type: Date, default: null },
    availableDate: { type: Date, default: null },
    untilDate: { type: Date, default: null },
    published: { type: Boolean, default: false },
    questions: { type: [questionSchema], default: [] },
  },
  { collection: "quizzes", timestamps: true }
);
export default quizSchema;
