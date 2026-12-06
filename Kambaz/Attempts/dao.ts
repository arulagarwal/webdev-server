import { v4 as uuidv4 } from "uuid";
import model from "./model";
const SUBMITTED = { status: { $ne: "IN_PROGRESS" } };
export default function AttemptsDao() {
  async function createInProgress(attempt) {
    const created = await model.create({
      ...attempt,
      _id: uuidv4(),
      status: "IN_PROGRESS",
      answers: [],
      results: [],
      score: 0,
      total: 0,
    });
    return created.toObject();
  }
  function findInProgress(quizId, userId) {
    return model
      .findOne({ quiz: quizId, user: userId, status: "IN_PROGRESS" })
      .lean();
  }
  function finalizeAttempt(attemptId, graded) {
    return model
      .findOneAndUpdate(
        { _id: attemptId, status: "IN_PROGRESS" },
        {
          $set: {
            answers: graded.answers,
            results: graded.results,
            score: graded.score,
            total: graded.total,
            status: "SUBMITTED",
            submittedAt: new Date(),
          },
        },
        { returnDocument: "after" }
      )
      .lean();
  }
  function countSubmittedAttempts(quizId, userId) {
    return model.countDocuments({ quiz: quizId, user: userId, ...SUBMITTED });
  }
  function findLatestAttempt(quizId, userId) {
    return model
      .findOne({ quiz: quizId, user: userId, ...SUBMITTED })
      .sort({ attempt: -1 })
      .lean();
  }
  async function findLatestAttemptsForCourse(courseId, userId) {
    const attempts = await model
      .find({ course: courseId, user: userId, ...SUBMITTED })
      .select("quiz attempt score total createdAt submittedAt")
      .sort({ attempt: -1 })
      .lean();
    const latest = new Map();
    for (const attempt of attempts) {
      if (!latest.has(attempt.quiz)) {
        latest.set(attempt.quiz, attempt);
      }
    }
    return [...latest.values()];
  }
  function deleteAttemptsForQuiz(quizId) {
    return model.deleteMany({ quiz: quizId });
  }
  return {
    createInProgress,
    findInProgress,
    finalizeAttempt,
    countSubmittedAttempts,
    findLatestAttempt,
    findLatestAttemptsForCourse,
    deleteAttemptsForQuiz,
  };
}