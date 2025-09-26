const express = require("express");
const routes = express.Router();
const profileRoutes = require("./profile");
const authRoutes = require("./auth");
const taskRoutes = require("./task");
const notificationRoutes = require("./notifications");
const groupRoutes = require("./group");
const projectRoutes = require("./project");

routes.use("/profile", profileRoutes);
routes.use("/auth", authRoutes);
routes.use("/task", taskRoutes);
routes.use("/notifications", notificationRoutes);
routes.use("/group", groupRoutes);
routes.use("/project", projectRoutes);

module.exports = routes;
