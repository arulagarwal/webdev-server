import mongoose from "mongoose";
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
    questions: { type: [mongoose.Schema.Types.Mixed], default: [] },
    answers: { type: [answerSchema], default: [] },
    results: { type: [resultSchema], default: [] },
    score: { type: Number, required: true },
    total: { type: Number, required: true },
  },
  { collection: "quizAttempts", timestamps: true }
);
attemptSchema.index({ quiz: 1, user: 1, attempt: 1 }, { unique: true });
export default attemptSchema;