# Kambaz Quizzes: server

The Node and Express API behind Kambaz, the course's learning management system, including the Kambaz Quizzes project: quizzes with three question types, student attempts graded on the server, and role checks on every Kambaz write.

- **Team:** Arul Agarwal and Gautam Mahajan, CS 5610-02.
- **Live API:** [webdev-server-project-mqrj.onrender.com](https://webdev-server-project-mqrj.onrender.com). It runs on Render's free tier, so the first request after a quiet spell can take up to a minute.
- **Client:** [webdev-client](https://github.com/arulagarwal/webdev-client/tree/project), live at [webdev-client-git-project-arul-agarwals-projects.vercel.app](https://webdev-client-git-project-arul-agarwals-projects.vercel.app).
- **Design and contract:** [docs/DESIGN.md](https://github.com/arulagarwal/webdev-client/blob/project/docs/DESIGN.md) in the client repo: the architecture, the data model, the rules and the design decisions.
- **Spec:** [Kambaz Quizzes requirements](https://kambaz.dev/2026/fall/webdev/project/quizzes).

## Stack

- Node with Express 5, written in TypeScript and run with tsx, so there's no build step.
- MongoDB through Mongoose 9.
- Sessions with express-session, stored in MongoDB by connect-mongo.
- uuid for document ids.

## Run it locally

1. Start MongoDB on `127.0.0.1:27017`.
2. Install the packages:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env`, and replace `SESSION_SECRET` with a long random phrase.
4. Load the seed and demo data into the `kambaz-project` database:
   ```bash
   for c in users courses modules assignments enrollments quizzes quizAttempts; do mongoimport --uri "mongodb://127.0.0.1:27017/kambaz-project" --collection "$c" --file "Kambaz/Database/$c.json" --jsonArray --maintainInsertionOrder; done
   ```
5. Start the server with `npm run dev`, which restarts on changes, or `npm start`. It listens on port 4000. `GET /hello` answers, and `GET /lab6/status` names the database it's using.
6. Run the client from its repo with `NEXT_PUBLIC_HTTP_SERVER=http://localhost:4000`, and open `http://localhost:3000`.

**Demo accounts:** any user in `Kambaz/Database/users.json`. `nick_fury` is faculty in RS101 and RS103, and `iron_man` is a student in RS101, where the demo quizzes cover every state: closed, open, open with an access code, not open yet, and unpublished. `iron_man` already has a score on the closed one.

## Environment

| Name | Local value | What it does |
|---|---|---|
| `DATABASE_CONNECTION_STRING` | `mongodb://127.0.0.1:27017/kambaz-project` | the MongoDB database to use (an Atlas address in production). Without it, the server uses the local `kambaz` database |
| `CLIENT_URL` | `http://localhost:3000` | the only origin CORS allows, with credentials |
| `SERVER_ENV` | `development` | any other value, or none, turns on the cross-site cookie (`SameSite=None; Secure`) and trusts the host's proxy |
| `SESSION_SECRET` | a long random phrase | signs the session cookie |
| `SERVER_URL` | `localhost:4000` | kept from the course setup; the code doesn't read it |
| `PORT` | not set | optional; the default is 4000 |

## Code layout

| Path | What it holds |
|---|---|
| `index.ts` | connects to MongoDB, sets up CORS and sessions, registers the routes, and turns validation and cast errors into a 400 with `{ message }` |
| `Kambaz/auth.ts` | the current user, `isFaculty` and `isAdmin`, and the guards that answer 401 and 403 |
| `Kambaz/<Entity>/` | `schema.ts`, `model.ts`, `dao.ts` and `routes.ts` for Users, Courses, Enrollments, Modules, Assignments, Quizzes and Attempts |
| `Kambaz/Quizzes/validate.ts` | the rules for quiz details and questions (400) |
| `Kambaz/Attempts/grade.ts` | grading, answer keys, and the student view of the questions. `npx tsx Kambaz/Attempts/grade.check.ts` checks it |
| `Kambaz/Database/*.json` | the seed and demo data |
| `Hello.ts`, `Lab5/`, `Lab6/` | the course labs' routes |

## API

**Who can call what:**
- **Faculty** means FACULTY, TA or ADMIN.
- **Member** means enrolled in the course; an ADMIN always counts.
- A route that needs a session answers 401 without one, and 403 when the caller may not do it.
- Errors are `{ message }`, with status 400, 401, 403, 404 or 409. Quiz gate errors add a `reason`. Three signed-out cases kept from the book answer a bare 401 instead: the profile, and the course and enrollment routes called with `current` as the user id.

**Users**

| Method | Path | Who | What |
|---|---|---|---|
| POST | `/api/users/signup` | anyone | creates a STUDENT or FACULTY account (any other role becomes STUDENT) and signs it in |
| POST | `/api/users/signin` | anyone | signs in |
| POST | `/api/users/signout` | anyone | ends the session |
| GET | `/api/users/profile` | signed in | the current user |
| GET | `/api/users` | anyone | all users, or filtered with `?role=` or `?name=`; passwords are never returned |
| GET | `/api/users/:userId` | anyone | one user |
| PUT | `/api/users/:userId` | the user, faculty (for non-admins) or an admin | updates the user. Only an admin changes their own role or makes an admin, and only the owner or an admin changes a password |
| POST | `/api/users` | faculty | adds a user; only an admin adds an admin |
| DELETE | `/api/users/:userId` | faculty (for non-admins) or an admin | deletes the user |

**Courses and enrollments**

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/api/courses` | anyone | all courses |
| GET | `/api/users/:userId/courses` | anyone; `current` needs a session | the courses a user is enrolled in |
| GET | `/api/courses/:courseId` | anyone | one course |
| POST | `/api/courses` | faculty | creates a course and enrolls its creator |
| PUT | `/api/courses/:courseId` | faculty member | updates the course |
| DELETE | `/api/courses/:courseId` | faculty member | deletes the course, its enrollments, its quizzes and their attempts |
| GET | `/api/courses/:cid/users` | anyone | the people enrolled in the course |
| GET | `/api/users/:uid/enrollments` | anyone; `current` needs a session | a user's enrollments |
| POST | `/api/users/:uid/courses/:cid` | the user themselves (except faculty, who join by creating the course or being added), or faculty of the course for someone else | enrolls the user |
| DELETE | `/api/users/:uid/courses/:cid` | the user, or faculty of the course | unenrolls the user |

**Modules and assignments**

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/api/courses/:courseId/modules` | anyone | the course's modules |
| POST | `/api/courses/:courseId/modules` | faculty member | adds a module |
| PUT, DELETE | `/api/modules/:moduleId` | faculty member of the module's course | updates or deletes it |
| GET | `/api/courses/:courseId/assignments` | anyone | the course's assignments |
| POST | `/api/courses/:courseId/assignments` | faculty member | adds an assignment |
| PUT, DELETE | `/api/assignments/:assignmentId` | faculty member of the assignment's course | updates or deletes it |

**Quizzes**

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/api/courses/:cid/quizzes` | member | faculty get every quiz, students the published ones; each with `points` and `questionCount`, never the questions |
| POST | `/api/courses/:cid/quizzes` | faculty member | creates "Unnamed Quiz" with the default settings |
| GET | `/api/quizzes/:qid` | member | faculty get the whole quiz; students get a published quiz without its questions or access code |
| PUT | `/api/quizzes/:qid` | faculty member | sets only the fields sent, and checks the questions when they're sent |
| DELETE | `/api/quizzes/:qid` | faculty member | deletes the quiz and its attempts |

**Attempts**

| Method | Path | Who | What |
|---|---|---|---|
| POST | `/api/quizzes/:qid/start` | member | for students, first records an attempt whose time ran out as submitted with no answers, then checks the gates (published, open, attempts left, access code). It resumes the student's attempt in progress, or saves a new one as in progress with its deadline (none without a time limit), so a reload or another browser keeps the same clock. Returns the questions without the answer key, the attempt number and the deadline. Faculty get the same for Preview, with nothing stored |
| POST | `/api/quizzes/:qid/attempts` | student member | finishes the attempt in progress with the sent number (409 if there isn't one), checks the gates again, grades the answers, and returns the stored attempt (201). More than 30 seconds after the deadline, it records the attempt with no answers and answers 403 with `reason` `TIME_UP` |
| POST | `/api/quizzes/:qid/preview` | faculty member | grades the answers without storing anything |
| GET | `/api/quizzes/:qid/attempts/latest` | member | first records an attempt whose time ran out, then your last submitted attempt, the attempts used and allowed, whether you can start, and the correct answers when the quiz allows it |
| GET | `/api/courses/:cid/attempts/latest` | member | your last score on each quiz in the course |

**Other:** `GET /hello`, `GET /lab6/status`, and the Lab 5 and Lab 6 routes from the course labs.
