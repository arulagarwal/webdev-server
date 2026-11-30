import { v4 as uuidv4 } from "uuid";
import model from "./model";

export const quizPoints = (questions = []) =>
  questions.reduce((sum, question) => sum + (question.points || 0), 0);

export const withTotals = (quiz) => ({
  ...quiz,
  points: quizPoints(quiz.questions),
  questionCount: (quiz.questions ?? []).length,
});

export const toSummary = (quiz, faculty) => {
  const { questions = [], accessCode = "", ...rest } = quiz;
  const summary = {
    ...rest,
    points: quizPoints(questions),
    questionCount: questions.length,
    hasAccessCode: accessCode !== "",
  };
  return faculty ? { ...summary, accessCode } : summary;
};

export default function QuizzesDao() {
  function findQuizzesForCourse(courseId) {
    return model.find({ course: courseId }).lean();
  }
  function findPublishedQuizzesForCourse(courseId) {
    return model.find({ course: courseId, published: true }).lean();
  }
  function findQuizById(quizId) {
    return model.findById(quizId).lean();
  }
  async function createQuiz(quiz) {
    const created = await model.create({ ...quiz, _id: uuidv4() });
    return created.toObject();
  }
  function updateQuiz(quizId, quizUpdates) {
    return model
      .findByIdAndUpdate(
        quizId,
        { $set: quizUpdates },
        { runValidators: true, returnDocument: "after" }
      )
      .lean();
  }
  function deleteQuiz(quizId) {
    return model.deleteOne({ _id: quizId });
  }
  function deleteQuizzesForCourse(courseId) {
    return model.deleteMany({ course: courseId });
  }
  return {
    findQuizzesForCourse,
    findPublishedQuizzesForCourse,
    findQuizById,
    createQuiz,
    updateQuiz,
    deleteQuiz,
    deleteQuizzesForCourse,
  };
}
