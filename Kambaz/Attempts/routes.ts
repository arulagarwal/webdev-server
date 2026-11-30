import AttemptsDao from "./dao";
import QuizzesDao, { toSummary } from "../Quizzes/dao";
import { requireUser, requireMember, isFaculty } from "../auth";
import {
  gradeAnswers,
  correctAnswersFor,
  toStudentQuestions,
  canShowCorrectAnswers,
} from "./grade";
const GATE_MESSAGES = {
  NOT_PUBLISHED: "This quiz isn't published yet",
  NOT_OPEN_YET: "This quiz isn't available yet",
  CLOSED: "This quiz is closed",
  NO_ATTEMPTS_LEFT: "You have no attempts left for this quiz",
  NO_QUESTIONS: "This quiz has no questions",
  WRONG_ACCESS_CODE: "The access code is incorrect",
};
const attemptsAllowedFor = (quiz) =>
  quiz.multipleAttempts ? quiz.howManyAttempts : 1;
const gateReason = (quiz, attemptsUsed, now = new Date()) => {
  if (!quiz.published) {
    return "NOT_PUBLISHED";
  }
  if (quiz.availableDate && now < new Date(quiz.availableDate)) {
    return "NOT_OPEN_YET";
  }
  if (quiz.untilDate && now > new Date(quiz.untilDate)) {
    return "CLOSED";
  }
  if (attemptsUsed >= attemptsAllowedFor(quiz)) {
    return "NO_ATTEMPTS_LEFT";
  }
  if ((quiz.questions ?? []).length === 0) {
    return "NO_QUESTIONS";
  }
  return null;
};
const sendGate = (res, reason) => {
  res
    .status(reason === "NO_QUESTIONS" ? 400 : 403)
    .json({ message: GATE_MESSAGES[reason], reason });
};
const accessCodeOk = (quiz, body) =>
  !quiz.accessCode || (body?.accessCode ?? "") === quiz.accessCode;
const readAnswers = (body) => {
  const answers = body?.answers;
  if (!Array.isArray(answers)) {
    return null;
  }
  const latest = new Map();
  for (const entry of answers) {
    if (!entry || typeof entry.question !== "string") {
      return null;
    }
    latest.set(entry.question, String(entry.answer ?? ""));
  }
  return [...latest].map(([question, answer]) => ({ question, answer }));
};
const forStudent = (attempt) => ({
  ...attempt,
  questions: toStudentQuestions(attempt.questions ?? [], false),
});
export default function AttemptRoutes(app) {
  const dao = AttemptsDao();
  const quizzesDao = QuizzesDao();
  const loadQuiz = async (req, res) => {
    if (!requireUser(req, res)) {
      return null;
    }
    const quiz = await quizzesDao.findQuizById(req.params.qid);
    if (!quiz) {
      res.status(404).json({ message: "Quiz not found" });
      return null;
    }
    const user = await requireMember(req, res, quiz.course);
    if (!user) {
      return null;
    }
    return { quiz, user };
  };
  const startQuiz = async (req, res) => {
    const loaded = await loadQuiz(req, res);
    if (!loaded) {
      return;
    }
    const { quiz, user } = loaded;
    const faculty = isFaculty(user);
    const attemptsUsed = faculty
      ? 0
      : await dao.countAttempts(quiz._id, user._id);
    if (!faculty) {
      const reason = gateReason(quiz, attemptsUsed);
      if (reason) {
        sendGate(res, reason);
        return;
      }
      if (!accessCodeOk(quiz, req.body)) {
        sendGate(res, "WRONG_ACCESS_CODE");
        return;
      }
    }
    res.json({
      quiz: toSummary(quiz, faculty),
      attempt: attemptsUsed + 1,
      questions: toStudentQuestions(quiz.questions ?? [], quiz.shuffleAnswers),
    });
  };
  const submitAttempt = async (req, res) => {
    const loaded = await loadQuiz(req, res);
    if (!loaded) {
      return;
    }
    const { quiz, user } = loaded;
    if (isFaculty(user)) {
      res
        .status(403)
        .json({ message: "Faculty preview quizzes instead of submitting attempts" });
      return;
    }
    const answers = readAnswers(req.body);
    const attempt = req.body?.attempt;
    if (!answers || !Number.isInteger(attempt) || attempt < 1) {
      res.status(400).json({
        message: "Send the answers as a list and the attempt number from start",
      });
      return;
    }
    const attemptsUsed = await dao.countAttempts(quiz._id, user._id);
    if (attempt !== attemptsUsed + 1) {
      res
        .status(409)
        .json({ message: "This attempt was already submitted or is out of date" });
      return;
    }
    const reason = gateReason(quiz, attemptsUsed);
    if (reason) {
      sendGate(res, reason);
      return;
    }
    if (!accessCodeOk(quiz, req.body)) {
      sendGate(res, "WRONG_ACCESS_CODE");
      return;
    }
    const questionIds = new Set(quiz.questions.map((question) => question._id));
    const kept = answers.filter((entry) => questionIds.has(entry.question));
    const { results, score, total } = gradeAnswers(quiz.questions, kept);
    try {
      const created = await dao.createAttempt({
        quiz: quiz._id,
        course: quiz.course,
        user: user._id,
        attempt,
        questions: quiz.questions,
        answers: kept,
        results,
        score,
        total,
      });
      res.status(201).json(forStudent(created));
    } catch (error) {
      if (error?.code === 11000) {
        res
          .status(409)
          .json({ message: "This attempt was already submitted or is out of date" });
        return;
      }
      throw error;
    }
  };
  const previewQuiz = async (req, res) => {
    const loaded = await loadQuiz(req, res);
    if (!loaded) {
      return;
    }
    const { quiz, user } = loaded;
    if (!isFaculty(user)) {
      res.status(403).json({ message: "Only faculty can preview a quiz" });
      return;
    }
    const answers = readAnswers(req.body);
    if (!answers) {
      res.status(400).json({ message: "Send the answers as a list" });
      return;
    }
    const questions = quiz.questions ?? [];
    res.json({
      ...gradeAnswers(questions, answers),
      correctAnswers: correctAnswersFor(questions),
    });
  };
  const findLatestAttempt = async (req, res) => {
    const loaded = await loadQuiz(req, res);
    if (!loaded) {
      return;
    }
    const { quiz, user } = loaded;
    const attemptsAllowed = attemptsAllowedFor(quiz);
    if (isFaculty(user)) {
      res.json({
        attempt: null,
        attemptsUsed: 0,
        attemptsAllowed,
        canStart: false,
        reason: null,
        correctAnswers: null,
      });
      return;
    }
    const [latest, attemptsUsed] = await Promise.all([
      dao.findLatestAttempt(quiz._id, user._id),
      dao.countAttempts(quiz._id, user._id),
    ]);
    const reason = gateReason(quiz, attemptsUsed);
    res.json({
      attempt: latest ? forStudent(latest) : null,
      attemptsUsed,
      attemptsAllowed,
      canStart: reason === null,
      reason,
      correctAnswers:
        latest && canShowCorrectAnswers(quiz)
          ? correctAnswersFor(latest.questions)
          : null,
    });
  };
  const findLatestScoresForCourse = async (req, res) => {
    const user = await requireMember(req, res, req.params.cid);
    if (!user) {
      return;
    }
    const latest = await dao.findLatestAttemptsForCourse(req.params.cid, user._id);
    res.json(
      latest.map(({ quiz, attempt, score, total, createdAt }) => ({
        quiz,
        attempt,
        score,
        total,
        createdAt,
      }))
    );
  };
  app.post("/api/quizzes/:qid/start", startQuiz);
  app.post("/api/quizzes/:qid/attempts", submitAttempt);
  app.post("/api/quizzes/:qid/preview", previewQuiz);
  app.get("/api/quizzes/:qid/attempts/latest", findLatestAttempt);
  app.get("/api/courses/:cid/attempts/latest", findLatestScoresForCourse);
}