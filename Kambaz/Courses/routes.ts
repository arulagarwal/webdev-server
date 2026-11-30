import CoursesDao from "./dao";
import EnrollmentsDao from "../Enrollments/dao";
import QuizzesDao from "../Quizzes/dao";
import AttemptsDao from "../Attempts/dao";
import { isFaculty, requireFacultyMember, requireUser } from "../auth";
export default function CourseRoutes(app) {
  const dao = CoursesDao();
  const enrollmentsDao = EnrollmentsDao();
  const quizzesDao = QuizzesDao();
  const attemptsDao = AttemptsDao();
  const findAllCourses = async (req, res) => {
    const courses = await dao.findAllCourses();
    res.send(courses);
  };

  const findCoursesForEnrolledUser = async (req, res) => {
    let { userId } = req.params;
    if (userId === "current") {
      const currentUser = req.session["currentUser"];
      if (!currentUser) {
        res.sendStatus(401);
        return;
      }
      userId = currentUser._id;
    }
    const courses = await enrollmentsDao.findCoursesForUser(userId);
    res.json(courses);
  };
  const findCourseById = async (req, res) => {
    const course = await dao.findCourseById(req.params.courseId);
    res.json(course);
  };
  const createCourse = async (req, res) => {
    const currentUser = requireUser(req, res);
    if (!currentUser) return;
    if (!isFaculty(currentUser)) {
      res.status(403).json({ message: "Only faculty can create courses" });
      return;
    }
    const newCourse = await dao.createCourse(req.body ?? {});
    await enrollmentsDao.enrollUserInCourse(currentUser._id, newCourse._id);
    res.json(newCourse);
  };
  const deleteCourse = async (req, res) => {
    const { courseId } = req.params;
    if (!(await requireFacultyMember(req, res, courseId))) return;
    const quizzes = await quizzesDao.findQuizzesForCourse(courseId);
    await enrollmentsDao.unenrollAllUsersFromCourse(courseId);
    const status = await dao.deleteCourse(courseId);
    await quizzesDao.deleteQuizzesForCourse(courseId);
    await Promise.all(
      quizzes.map((quiz) => attemptsDao.deleteAttemptsForQuiz(quiz._id)),
    );
    res.send(status);
  };
  const updateCourse = async (req, res) => {
    const { courseId } = req.params;
    if (!(await requireFacultyMember(req, res, courseId))) return;
    const { _id, ...courseUpdates } = req.body ?? {};
    const status = await dao.updateCourse(courseId, courseUpdates);
    res.send(status);
  };
  const findUsersForCourse = async (req, res) => {
    const { cid } = req.params;
    const users = await enrollmentsDao.findUsersForCourse(cid);
    res.json(users);
  };
  app.get("/api/courses", findAllCourses);
  app.get("/api/users/:userId/courses", findCoursesForEnrolledUser);
  app.get("/api/courses/:courseId", findCourseById);
  app.post("/api/courses", createCourse);
  app.delete("/api/courses/:courseId", deleteCourse);
  app.put("/api/courses/:courseId", updateCourse);
  app.get("/api/courses/:cid/users", findUsersForCourse);
}
