const express = require("express");
const routes = express.Router();
const profileRoutes = require("./profile");
const authRoutes = require("./auth");
const taskRoutes = require("./task");
const notificationRoutes = require("./notifications");
const groupRoutes = require("./group");
const projectRoutes = require("./project");
const roleRoutes = require("./role");
const yesnoRoutes = require("./yesno");
const userController = require("../controllers/userController");
const departmentController = require("../controllers/departmentController");
const projectListController = require("../controllers/projectListController");
const permissionController = require("../controllers/permissionController");
const auth = require("../middleware/auth");

routes.use("/profile", profileRoutes);
routes.use("/auth", authRoutes);
routes.use("/task", taskRoutes);
routes.use("/notifications", notificationRoutes);
routes.use("/group", groupRoutes);
routes.use("/project", projectRoutes);
routes.use("/roles", roleRoutes);
routes.use("/yesno", yesnoRoutes);
// Simple list endpoints for RolePermission form
routes.get("/users", auth, userController.getUsers);
routes.get("/departments", departmentController.getDepartments);
routes.get("/projects", projectListController.getProjectsList);
// Permissions list
routes.get("/permissions", permissionController.getPermissions);

module.exports = routes;
