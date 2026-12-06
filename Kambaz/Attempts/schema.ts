import mongoose from "mongoose";
export const ATTEMPT_STATUSES = ["IN_PROGRESS", "SUBMITTED"];
const answerSchema = new mongoose.Schema(
  {
    question: { type: String, required: true },
    answer: { type: String, default: "" },
  },
  { _id: false }
);
const resultSchema = new mongoose.Schema(
  {
    question: { type: String, required: true },
    correct: { type: Boolean, required: true },
    points: { type: Number, required: true },
  },
  { _id: false }
);
const attemptSchema = new mongoose.Schema(
  {
    _id: String,
    quiz: { type: String, required: true },
    course: { type: String, required: true },
    user: { type: String, required: true },
    attempt: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ATTEMPT_STATUSES, default: "SUBMITTED" },
    startedAt: { type: Date, default: null },
    deadline: { type: Date, default: null },
    submittedAt: { type: Date, default: null },
    questions: { type: [mongoose.Schema.Types.Mixed], default: [] },
    answers: { type: [answerSchema], default: [] },
    results: { type: [resultSchema], default: [] },
    score: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
  },
  { collection: "quizAttempts", timestamps: true }
);
attemptSchema.index({ quiz: 1, user: 1, attempt: 1 }, { unique: true });
export default attemptSchema;