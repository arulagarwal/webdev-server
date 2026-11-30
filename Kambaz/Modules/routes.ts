import ModulesDao from "./dao";
import { requireFacultyMember, requireUser } from "../auth";
export default function ModuleRoutes(app) {
  const dao = ModulesDao();
  const findModulesForCourse = async (req, res) => {
    const { courseId } = req.params;
    const modules = await dao.findModulesForCourse(courseId);
    res.json(modules);
  };
  const createModuleForCourse = async (req, res) => {
    const { courseId } = req.params;
    if (!(await requireFacultyMember(req, res, courseId))) return;
    const created = await dao.createModule({
      ...(req.body ?? {}),
      course: courseId,
    });
    res.json(created);
  };
  const requireModuleFaculty = async (req, res) => {
    if (!requireUser(req, res)) return null;
    const found = await dao.findModuleById(req.params.moduleId);
    if (!found) {
      res.status(404).json({ message: "Module not found" });
      return null;
    }
    return requireFacultyMember(req, res, found.course);
  };
  const deleteModule = async (req, res) => {
    if (!(await requireModuleFaculty(req, res))) return;
    const status = await dao.deleteModule(req.params.moduleId);
    res.send(status);
  };
  const updateModule = async (req, res) => {
    if (!(await requireModuleFaculty(req, res))) return;
    const { _id, course, ...moduleUpdates } = req.body ?? {};
    const status = await dao.updateModule(req.params.moduleId, moduleUpdates);
    res.send(status);
  };
  app.get("/api/courses/:courseId/modules", findModulesForCourse);
  app.post("/api/courses/:courseId/modules", createModuleForCourse);
  app.delete("/api/modules/:moduleId", deleteModule);
  app.put("/api/modules/:moduleId", updateModule);
}
