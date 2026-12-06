import AttemptsDao from "./dao";
import QuizzesDao, { toSummary } from "../Quizzes/dao";
import { requireUser, requireMember, isFaculty } from "../auth";
import {
  gradeAnswers,
  correctAnswersFor,
  toStudentQuestions,
  canShowCorrectAnswers,
} from "./grade";
const GRACE_MS = 30 * 1000;
const GATE_MESSAGES = {
  NOT_PUBLISHED: "This quiz isn't published yet",
  NOT_OPEN_YET: "This quiz isn't available yet",
  CLOSED: "This quiz is closed",
  NO_ATTEMPTS_LEFT: "You have no attempts left for this quiz",
  NO_QUESTIONS: "This quiz has no questions",
  WRONG_ACCESS_CODE: "The access code is incorrect",
  TIME_UP: "Time is up for this attempt",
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
const previewDeadline = (quiz, now) =>
  quiz.timeLimit > 0 ? new Date(now.getTime() + quiz.timeLimit * 60 * 1000) : null;
const deadlineFor = (quiz, now) => {
  const byLimit = previewDeadline(quiz, now);
  if (!byLimit || !quiz.untilDate) {
    return byLimit;
  }
  return new Date(Math.min(byLimit.getTime(), new Date(quiz.untilDate).getTime()));
};
const isExpired = (attempt, now) =>
  Boolean(attempt.deadline) &&
  now.getTime() > new Date(attempt.deadline).getTime() + GRACE_MS;
const closedButInGrace = (quiz, attempt, now) => {
  if (!quiz.untilDate) {
    return false;
  }
  const until = new Date(quiz.untilDate).getTime();
  const started = attempt.startedAt ? new Date(attempt.startedAt).getTime() : 0;
  return started < until && now.getTime() <= until + GRACE_MS;
};
const submittedTime = (attempt) => attempt.submittedAt ?? attempt.createdAt;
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
  createdAt: submittedTime(attempt),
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
  const finalizeAbandoned = (attempt) =>
    dao.finalizeAttempt(attempt._id, {
      answers: [],
      ...gradeAnswers(attempt.questions ?? [], []),
    });
  const settleExpired = async (quizId, userId, now) => {
    const inProgress = await dao.findInProgress(quizId, userId);
    if (inProgress && isExpired(inProgress, now)) {
      await finalizeAbandoned(inProgress);
      return null;
    }
    return inProgress;
  };
  const startQuiz = async (req, res) => {
    const loaded = await loadQuiz(req, res);
    if (!loaded) {
      return;
    }
    const { quiz, user } = loaded;
    const now = new Date();
    if (isFaculty(user)) {
      res.json({
        quiz: toSummary(quiz, true),
        attempt: 1,
        deadline: previewDeadline(quiz, now),
        questions: toStudentQuestions(quiz.questions ?? [], quiz.shuffleAnswers),
      });
      return;
    }
    let inProgress = await settleExpired(quiz._id, user._id, now);
    const attemptsUsed = await dao.countSubmittedAttempts(quiz._id, user._id);
    const reason = gateReason(quiz, attemptsUsed, now);
    if (reason) {
      sendGate(res, reason);
      return;
    }
    if (!accessCodeOk(quiz, req.body)) {
      sendGate(res, "WRONG_ACCESS_CODE");
      return;
    }
    if (!inProgress) {
      try {
        inProgress = await dao.createInProgress({
          quiz: quiz._id,
          course: quiz.course,
          user: user._id,
          attempt: attemptsUsed + 1,
          questions: quiz.questions ?? [],
          startedAt: now,
          deadline: deadlineFor(quiz, now),
        });
      } catch (error) {
        if (error?.code !== 11000) {
          throw error;
        }
        inProgress = await dao.findInProgress(quiz._id, user._id);
        if (!inProgress) {
          res.status(409).json({ message: "This attempt was just started or submitted" });
          return;
        }
      }
    }
    res.json({
      quiz: toSummary(quiz, false),
      attempt: inProgress.attempt,
      deadline: inProgress.deadline,
      questions: toStudentQuestions(inProgress.questions ?? [], quiz.shuffleAnswers),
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
    const now = new Date();
    const inProgress = await dao.findInProgress(quiz._id, user._id);
    if (!inProgress || inProgress.attempt !== attempt) {
      res
        .status(409)
        .json({ message: "This attempt was already submitted or is out of date" });
      return;
    }
    if (isExpired(inProgress, now)) {
      await finalizeAbandoned(inProgress);
      sendGate(res, "TIME_UP");
      return;
    }
    const attemptsUsed = await dao.countSubmittedAttempts(quiz._id, user._id);
    const reason = gateReason(quiz, attemptsUsed, now);
    if (reason && !(reason === "CLOSED" && closedButInGrace(quiz, inProgress, now))) {
      sendGate(res, reason);
      return;
    }
    if (!accessCodeOk(quiz, req.body)) {
      sendGate(res, "WRONG_ACCESS_CODE");
      return;
    }
    const questions = inProgress.questions ?? [];
    const questionIds = new Set(questions.map((question) => question._id));
    const kept = answers.filter((entry) => questionIds.has(entry.question));
    const saved = await dao.finalizeAttempt(inProgress._id, {
      answers: kept,
      ...gradeAnswers(questions, kept),
    });
    if (!saved) {
      res
        .status(409)
        .json({ message: "This attempt was already submitted or is out of date" });
      return;
    }
    res.status(201).json(forStudent(saved));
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
    const now = new Date();
    await settleExpired(quiz._id, user._id, now);
    const [latest, attemptsUsed] = await Promise.all([
      dao.findLatestAttempt(quiz._id, user._id),
      dao.countSubmittedAttempts(quiz._id, user._id),
    ]);
    const reason = gateReason(quiz, attemptsUsed, now);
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
      latest.map((attempt) => ({
        quiz: attempt.quiz,
        attempt: attempt.attempt,
        score: attempt.score,
        total: attempt.total,
        createdAt: submittedTime(attempt),
      }))
    );
  };
  app.post("/api/quizzes/:qid/start", startQuiz);
  app.post("/api/quizzes/:qid/attempts", submitAttempt);
  app.post("/api/quizzes/:qid/preview", previewQuiz);
  app.get("/api/quizzes/:qid/attempts/latest", findLatestAttempt);
  app.get("/api/courses/:cid/attempts/latest", findLatestScoresForCourse);
}