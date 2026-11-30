import AssignmentsDao from "./dao";
import { requireFacultyMember, requireUser } from "../auth";
export default function AssignmentRoutes(app) {
  const dao = AssignmentsDao();
  const findAssignmentsForCourse = async (req, res) => {
    const assignments = await dao.findAssignmentsForCourse(req.params.courseId);
    res.json(assignments);
  };
  const createAssignmentForCourse = async (req, res) => {
    const { courseId } = req.params;
    if (!(await requireFacultyMember(req, res, courseId))) return;
    const created = await dao.createAssignment({
      ...(req.body ?? {}),
      course: courseId,
    });
    res.json(created);
  };
  const requireAssignmentFaculty = async (req, res) => {
    if (!requireUser(req, res)) return null;
    const found = await dao.findAssignmentById(req.params.assignmentId);
    if (!found) {
      res.status(404).json({ message: "Assignment not found" });
      return null;
    }
    return requireFacultyMember(req, res, found.course);
  };
  const updateAssignment = async (req, res) => {
    if (!(await requireAssignmentFaculty(req, res))) return;
    const { _id, course, ...assignmentUpdates } = req.body ?? {};
    const updated = await dao.updateAssignment(
      req.params.assignmentId,
      assignmentUpdates,
    );
    res.json(updated);
  };
  const deleteAssignment = async (req, res) => {
    if (!(await requireAssignmentFaculty(req, res))) return;
    await dao.deleteAssignment(req.params.assignmentId);
    res.sendStatus(200);
  };
  app.get("/api/courses/:courseId/assignments", findAssignmentsForCourse);
  app.post("/api/courses/:courseId/assignments", createAssignmentForCourse);
  app.put("/api/assignments/:assignmentId", updateAssignment);
  app.delete("/api/assignments/:assignmentId", deleteAssignment);
}
