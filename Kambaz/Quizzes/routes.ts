import QuizzesDao, { withTotals, toSummary } from "./dao";
import AttemptsDao from "../Attempts/dao";
import {
  requireUser,
  requireMember,
  requireFacultyMember,
  isFaculty,
} from "../auth";
import { validateQuizDetails, validateQuestions } from "./validate";

const EDITABLE_FIELDS = [
  "title",
  "description",
  "quizType",
  "assignmentGroup",
  "shuffleAnswers",
  "timeLimit",
  "multipleAttempts",
  "howManyAttempts",
  "showCorrectAnswers",
  "accessCode",
  "oneQuestionAtATime",
  "webcamRequired",
  "lockQuestionsAfterAnswering",
  "dueDate",
  "availableDate",
  "untilDate",
  "published",
  "questions",
];
const DATE_FIELDS = ["dueDate", "availableDate", "untilDate"];

export default function QuizRoutes(app) {
  const dao = QuizzesDao();
  const attemptsDao = AttemptsDao();

  const loadQuiz = async (req, res, guard) => {
    if (!requireUser(req, res)) {
      return null;
    }
    const quiz = await dao.findQuizById(req.params.qid);
    if (!quiz) {
      res.status(404).json({ message: "Quiz not found" });
      return null;
    }
    const user = await guard(req, res, quiz.course);
    if (!user) {
      return null;
    }
    return { quiz, user };
  };

  const findQuizzesForCourse = async (req, res) => {
    const { cid } = req.params;
    const user = await requireMember(req, res, cid);
    if (!user) {
      return;
    }
    const faculty = isFaculty(user);
    const quizzes = faculty
      ? await dao.findQuizzesForCourse(cid)
      : await dao.findPublishedQuizzesForCourse(cid);
    res.json(quizzes.map((quiz) => toSummary(quiz, faculty)));
  };

  const createQuizForCourse = async (req, res) => {
    const { cid } = req.params;
    const user = await requireFacultyMember(req, res, cid);
    if (!user) {
      return;
    }
    const created = await dao.createQuiz({ course: cid });
    res.json(withTotals(created));
  };

  const findQuizById = async (req, res) => {
    const loaded = await loadQuiz(req, res, requireMember);
    if (!loaded) {
      return;
    }
    const { quiz, user } = loaded;
    if (isFaculty(user)) {
      res.json(withTotals(quiz));
      return;
    }
    if (!quiz.published) {
      res.status(404).json({ message: "Quiz not found" });
      return;
    }
    res.json(toSummary(quiz, false));
  };

  const updateQuiz = async (req, res) => {
    const loaded = await loadQuiz(req, res, requireFacultyMember);
    if (!loaded) {
      return;
    }
    const body = req.body ?? {};
    const updates = {};
    for (const field of EDITABLE_FIELDS) {
      if (field in body) {
        updates[field] =
          DATE_FIELDS.includes(field) && body[field] === "" ? null : body[field];
      }
    }
    const problem =
      validateQuizDetails(updates, loaded.quiz) ??
      ("questions" in updates ? validateQuestions(updates.questions) : null);
    if (problem) {
      res.status(400).json({ message: problem });
      return;
    }
    const updated = await dao.updateQuiz(req.params.qid, updates);
    res.json(withTotals(updated));
  };

  const deleteQuiz = async (req, res) => {
    const loaded = await loadQuiz(req, res, requireFacultyMember);
    if (!loaded) {
      return;
    }
    await dao.deleteQuiz(req.params.qid);
    await attemptsDao.deleteAttemptsForQuiz(req.params.qid);
    res.sendStatus(200);
  };

  app.get("/api/courses/:cid/quizzes", findQuizzesForCourse);
  app.post("/api/courses/:cid/quizzes", createQuizForCourse);
  app.get("/api/quizzes/:qid", findQuizById);
  app.put("/api/quizzes/:qid", updateQuiz);
  app.delete("/api/quizzes/:qid", deleteQuiz);
}
