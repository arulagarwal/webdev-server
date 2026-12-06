import EnrollmentsDao from "./dao";
import { isAdmin, isFaculty, isMember, requireUser } from "../auth";
export default function EnrollmentRoutes(app) {
  const dao = EnrollmentsDao();
  const resolveUserId = (req, res) => {
    let { uid } = req.params;
    if (uid === "current") {
      const currentUser = req.session["currentUser"];
      if (!currentUser) {
        res.sendStatus(401);
        return null;
      }
      uid = currentUser._id;
    }
    return uid;
  };
  const allowedTarget = async (req, res, enrolling) => {
    const caller = requireUser(req, res);
    if (!caller) return null;
    const { uid, cid } = req.params;
    const userId = uid === "current" ? caller._id : uid;
    if (userId === caller._id) {
      if (enrolling && isFaculty(caller) && !isAdmin(caller)) {
        res.status(403).json({
          message: "Faculty join a course by creating it or by being added to it",
        });
        return null;
      }
      return userId;
    }
    if (!(isFaculty(caller) && (await isMember(caller, cid)))) {
      res.status(403).json({
        message: "Only faculty of this course can change someone else's enrollment",
      });
      return null;
    }
    return userId;
  };
  const findEnrollmentsForUser = async (req, res) => {
    const userId = resolveUserId(req, res);
    if (!userId) return;
    const enrollments = await dao.findEnrollmentsForUser(userId);
    res.json(enrollments);
  };
  const enrollUserInCourse = async (req, res) => {
    const userId = await allowedTarget(req, res, true);
    if (!userId) return;
    const { cid } = req.params;
    const existing = await dao.findEnrollmentsForUser(userId);
    const enrolled = existing.some((enrollment) => enrollment.course === cid);
    if (!enrolled) {
      await dao.enrollUserInCourse(userId, cid);
    }
    const enrollments = await dao.findEnrollmentsForUser(userId);
    res.json(enrollments);
  };
  const unenrollUserFromCourse = async (req, res) => {
    const userId = await allowedTarget(req, res, false);
    if (!userId) return;
    await dao.unenrollUserFromCourse(userId, req.params.cid);
    const enrollments = await dao.findEnrollmentsForUser(userId);
    res.json(enrollments);
  };
  app.get("/api/users/:uid/enrollments", findEnrollmentsForUser);
  app.post("/api/users/:uid/courses/:cid", enrollUserInCourse);
  app.delete("/api/users/:uid/courses/:cid", unenrollUserFromCourse);
}
