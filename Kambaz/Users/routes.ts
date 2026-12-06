import UsersDao from "./dao";
import { isAdmin, isFaculty, requireUser } from "../auth";
const SIGNUP_ROLES = ["STUDENT", "FACULTY"];
const ROLES = ["STUDENT", "FACULTY", "TA", "ADMIN", "USER"];

const canManage = (caller, target) =>
  isAdmin(caller) || (isFaculty(caller) && target.role !== "ADMIN");

const updateProblem = (caller, target, updates) => {
  const self = caller._id === target._id;
  const admin = isAdmin(caller);
  if (!self && !canManage(caller, target)) {
    return { status: 403, message: "You can't edit this user" };
  }
  if ("role" in updates && updates.role !== target.role) {
    if (!ROLES.includes(updates.role)) {
      return { status: 400, message: "Unknown role" };
    }
    if (self && !admin) {
      return { status: 403, message: "Only an admin can change your role" };
    }
    if (updates.role === "ADMIN" && !admin) {
      return { status: 403, message: "Only an admin can make someone an admin" };
    }
  }
  if ("password" in updates && !self && !admin) {
    return {
      status: 403,
      message: "Only the owner or an admin can change a password",
    };
  }
  return null;
};

export default function UserRoutes(app) {
  const dao = UsersDao();
  const signin = async (req, res) => {
    const { username, password } = req.body;
    const currentUser = await dao.findUserByCredentials(username, password);
    if (!currentUser) {
      res.status(401).json({ message: "Unable to login. Try again later." });
      return;
    }
    req.session["currentUser"] = currentUser;
    res.json(currentUser);
  };

  const signup = async (req, res) => {
    const body = req.body ?? {};
    const existing = await dao.findUserByUsername(body.username);
    if (existing) {
      res.status(400).json({ message: "Username already taken" });
      return;
    }
    const role = SIGNUP_ROLES.includes(body.role) ? body.role : "STUDENT";
    const created = await dao.createUser({ ...body, role });
    const { password, ...currentUser } = created.toObject();
    req.session["currentUser"] = currentUser;
    res.json(currentUser);
  };
  const signout = async (req, res) => {
    req.session.destroy();
    res.sendStatus(200);
  };
  const profile = async (req, res) => {
    const currentUser = req.session["currentUser"];
    if (!currentUser) {
      res.sendStatus(401);
      return;
    }
    res.json(currentUser);
  };
  const findAllUsers = async (req, res) => {
    const { role, name } = req.query;
    if (role) {
      const users = await dao.findUsersByRole(role);
      res.json(users);
      return;
    }
    if (name) {
      const users = await dao.findUsersByPartialName(name);
      res.json(users);
      return;
    }
    const users = await dao.findAllUsers();
    res.json(users);
  };
  const findUserById = async (req, res) => {
    const user = await dao.findUserById(req.params.userId);
    res.json(user);
  };
  const updateUser = async (req, res) => {
    const caller = requireUser(req, res);
    if (!caller) return;
    const { userId } = req.params;
    const target = await dao.findUserById(userId);
    if (!target) {
      res.status(404).json({ message: "User not found" });
      return;
    }
    const { _id, ...updates } = req.body ?? {};
    if (typeof updates.password !== "string" || updates.password.trim() === "") {
      delete updates.password;
    }
    const problem = updateProblem(caller, target, updates);
    if (problem) {
      res.status(problem.status).json({ message: problem.message });
      return;
    }
    await dao.updateUser(userId, updates);
    const updated = await dao.findUserById(userId);
    if (caller._id === userId) {
      req.session["currentUser"] = updated.toObject();
    }
    res.json(updated);
  };
  const createUser = async (req, res) => {
    const caller = requireUser(req, res);
    if (!caller) return;
    if (!isFaculty(caller)) {
      res.status(403).json({ message: "Only faculty can add people" });
      return;
    }
    const body = req.body ?? {};
    const role = body.role ?? "STUDENT";
    if (!ROLES.includes(role)) {
      res.status(400).json({ message: "Unknown role" });
      return;
    }
    if (role === "ADMIN" && !isAdmin(caller)) {
      res.status(403).json({ message: "Only an admin can create an admin" });
      return;
    }
    if (await dao.findUserByUsername(body.username)) {
      res.status(400).json({ message: "Username already taken" });
      return;
    }
    const created = await dao.createUser({ ...body, role });
    const { password, ...user } = created.toObject();
    res.json(user);
  };
  const deleteUser = async (req, res) => {
    const caller = requireUser(req, res);
    if (!caller) return;
    const target = await dao.findUserById(req.params.userId);
    if (!target) {
      res.status(404).json({ message: "User not found" });
      return;
    }
    if (!canManage(caller, target)) {
      res.status(403).json({ message: "You can't delete this user" });
      return;
    }
    const status = await dao.deleteUser(req.params.userId);
    res.json(status);
  };
  app.post("/api/users/signup", signup);
  app.post("/api/users/signin", signin);
  app.post("/api/users/signout", signout);
  app.get("/api/users/profile", profile);
  app.get("/api/users", findAllUsers);
  app.get("/api/users/:userId", findUserById);
  app.put("/api/users/:userId", updateUser);
  app.post("/api/users", createUser);
  app.delete("/api/users/:userId", deleteUser);
}
