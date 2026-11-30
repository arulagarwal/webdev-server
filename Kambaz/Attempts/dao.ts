import { v4 as uuidv4 } from "uuid";
import model from "./model";
export default function AttemptsDao() {
  async function createAttempt(attempt) {
    const created = await model.create({ ...attempt, _id: uuidv4() });
    return created.toObject();
  }
  function countAttempts(quizId, userId) {
    return model.countDocuments({ quiz: quizId, user: userId });
  }
  function findLatestAttempt(quizId, userId) {
    return model
      .findOne({ quiz: quizId, user: userId })
      .sort({ attempt: -1 })
      .lean();
  }
  async function findLatestAttemptsForCourse(courseId, userId) {
    const attempts = await model
      .find({ course: courseId, user: userId })
      .select("quiz attempt score total createdAt")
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
    createAttempt,
    countAttempts,
    findLatestAttempt,
    findLatestAttemptsForCourse,
    deleteAttemptsForQuiz,
  };
}