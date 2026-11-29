import assert from "node:assert/strict";
import {
  answerKey,
  isCorrect,
  gradeAnswers,
  correctAnswersFor,
  toStudentQuestions,
  canShowCorrectAnswers,
} from "./grade";
const multipleChoice = {
  _id: "q1",
  type: "MULTIPLE_CHOICE",
  title: "Planets",
  points: 4,
  question: "<p>Which planet is red?</p>",
  choices: [
    { _id: "c1", text: "Venus", correct: false },
    { _id: "c2", text: "Mars", correct: true },
    { _id: "c3", text: "Jupiter", correct: false },
  ],
  correctAnswer: true,
  possibleAnswers: [],
};
const trueFalse = {
  _id: "q2",
  type: "TRUE_FALSE",
  title: "Sun",
  points: 2,
  question: "<p>The sun is a star.</p>",
  choices: [],
  correctAnswer: true,
  possibleAnswers: [],
};
const fillInBlank = {
  _id: "q3",
  type: "FILL_IN_BLANK",
  title: "Capital",
  points: 3,
  question: "<p>The capital of France is ___.</p>",
  choices: [],
  correctAnswer: true,
  possibleAnswers: ["Paris", "paris, france"],
};
const questions = [multipleChoice, trueFalse, fillInBlank];

assert.deepEqual(answerKey(multipleChoice), ["c2"]);
assert.deepEqual(answerKey(trueFalse), ["true"]);
assert.deepEqual(answerKey(fillInBlank), ["Paris", "paris, france"]);

assert.equal(isCorrect(multipleChoice, "c2"), true);
assert.equal(isCorrect(multipleChoice, "c1"), false);
assert.equal(isCorrect(trueFalse, "true"), true);
assert.equal(isCorrect(trueFalse, "false"), false);
assert.equal(isCorrect(fillInBlank, "  PARIS "), true);
assert.equal(isCorrect(fillInBlank, "Paris, France"), true);
assert.equal(isCorrect(fillInBlank, "London"), false);
assert.equal(isCorrect(fillInBlank, "   "), false);
assert.equal(isCorrect(fillInBlank, undefined), false);

const allRight = gradeAnswers(questions, [
  { question: "q1", answer: "c2" },
  { question: "q2", answer: "true" },
  { question: "q3", answer: "paris" },
]);
assert.equal(allRight.score, 9);
assert.equal(allRight.total, 9);
assert.deepEqual(allRight.results, [
  { question: "q1", correct: true, points: 4 },
  { question: "q2", correct: true, points: 2 },
  { question: "q3", correct: true, points: 3 },
]);

const someWrong = gradeAnswers(questions, [
  { question: "q1", answer: "c3" },
  { question: "q3", answer: "Paris" },
]);
assert.equal(someWrong.score, 3);
assert.equal(someWrong.total, 9);
assert.deepEqual(
  someWrong.results.map((result) => result.correct),
  [false, false, true]
);

assert.deepEqual(gradeAnswers([], []), { results: [], score: 0, total: 0 });

assert.deepEqual(correctAnswersFor(questions), {
  q1: ["c2"],
  q2: ["true"],
  q3: ["Paris", "paris, france"],
});

const forStudents = toStudentQuestions(questions, false);
for (const question of forStudents) {
  assert.equal("correctAnswer" in question, false);
  assert.equal("possibleAnswers" in question, false);
  for (const choice of question.choices) {
    assert.equal("correct" in choice, false);
  }
}
assert.deepEqual(
  forStudents[0].choices.map((choice) => choice._id),
  ["c1", "c2", "c3"]
);
const shuffledForStudents = toStudentQuestions(questions, true);
assert.deepEqual(
  shuffledForStudents[0].choices.map((choice) => choice._id).sort(),
  ["c1", "c2", "c3"]
);
assert.equal(multipleChoice.choices[0].correct, false);

const now = new Date("2026-12-01T12:00:00Z");
assert.equal(canShowCorrectAnswers({ showCorrectAnswers: "IMMEDIATELY" }, now), true);
assert.equal(canShowCorrectAnswers({ showCorrectAnswers: "NEVER" }, now), false);
assert.equal(
  canShowCorrectAnswers({ showCorrectAnswers: "AFTER_DUE_DATE", dueDate: null }, now),
  true
);
assert.equal(
  canShowCorrectAnswers(
    { showCorrectAnswers: "AFTER_DUE_DATE", dueDate: "2026-12-05T00:00:00Z" },
    now
  ),
  false
);
assert.equal(
  canShowCorrectAnswers(
    { showCorrectAnswers: "AFTER_DUE_DATE", dueDate: "2026-11-30T00:00:00Z" },
    now
  ),
  true
);

console.log("All grade checks passed");