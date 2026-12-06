import EnrollmentModel from "./Enrollments/model";

const FACULTY_ROLES = ["FACULTY", "TA", "ADMIN"];

export const currentUser = (req) => req.session["currentUser"];

export const isFaculty = (user) => !!user && FACULTY_ROLES.includes(user.role);

export const isAdmin = (user) => !!user && user.role === "ADMIN";

export function requireUser(req, res) {
  const user = currentUser(req);
  if (!user) {
    res.status(401).json({ message: "Sign in first" });
    return null;
  }
  return user;
}

export async function isMember(user, courseId) {
  if (isAdmin(user)) {
    return true;
  }
  const enrollment = await EnrollmentModel.exists({
    user: user._id,
    course: courseId,
  });
  return !!enrollment;
}

export async function requireMember(req, res, courseId) {
  const user = requireUser(req, res);
  if (!user) {
    return null;
  }
  if (!(await isMember(user, courseId))) {
    res.status(403).json({ message: "You are not enrolled in this course" });
    return null;
  }
  return user;
}

export async function requireFacultyMember(req, res, courseId) {
  const user = await requireMember(req, res, courseId);
  if (!user) {
    return null;
  }
  if (!isFaculty(user)) {
    res.status(403).json({ message: "Only faculty can do this" });
    return null;
  }
  return user;
}
