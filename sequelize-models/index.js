// Register models here
const User = require("./User");
const Department = require("./Department");
const Task = require("./Task");
const Project = require("./Project");
const ProjectMember = require("./ProjectMember");
const Group = require("./Group");
const GroupMember = require("./GroupMember");
const PasswordResetToken = require("./PasswordResetToken");
const Notification = require("./Notification");
const Designation = require("./Designation");
const Permission = require("./Permission");
const Role = require("./Role");
const TaskAction = require("./TaskAction");
const TaskCollaborator = require("./TaskCollaborator");

// Associations
User.belongsTo(Department, { foreignKey: "department_id", as: "department" });
User.belongsTo(User, { foreignKey: "l1_manager_id", as: "l1_manager" });
User.belongsTo(User, { foreignKey: "l2_manager_id", as: "l2_manager" });
User.belongsTo(Designation, {
  foreignKey: "designation_id",
  as: "designation",
});
Task.belongsTo(User, { foreignKey: "assigned_by", as: "givenBy" });
Task.belongsTo(User, { foreignKey: "assigned_to", as: "assignee" });
Task.belongsTo(Project, { foreignKey: "project_id", as: "project" });
Project.belongsTo(User, { foreignKey: "created_by", as: "creator" });
// Task actions
TaskAction.belongsTo(Task, { foreignKey: "task_id", as: "task" });
TaskAction.belongsTo(User, { foreignKey: "user_id", as: "user" });
// Add reverse association for Task actions
Task.hasMany(TaskAction, { foreignKey: "task_id", as: "actions" });

// Task collaborators
TaskCollaborator.belongsTo(Task, { foreignKey: "task_id", as: "task" });
TaskCollaborator.belongsTo(User, { foreignKey: "user_id", as: "user" });
Project.belongsTo(Department, {
  foreignKey: "department_id",
  as: "department",
});

// Many-to-many: projects <-> users via project_members
Project.belongsToMany(User, {
  through: ProjectMember,
  foreignKey: "project_id",
  otherKey: "user_id",
  as: "members",
});
User.belongsToMany(Project, {
  through: ProjectMember,
  foreignKey: "user_id",
  otherKey: "project_id",
  as: "projects",
});

// Many-to-many: groups <-> users via group_members
Group.belongsToMany(User, {
  through: GroupMember,
  foreignKey: "group_id",
  otherKey: "user_id",
  as: "members",
});
User.belongsToMany(Group, {
  through: GroupMember,
  foreignKey: "user_id",
  otherKey: "group_id",
  as: "groups",
});

module.exports = {
  User,
  Department,
  Task,
  Project,
  ProjectMember,
  Group,
  Notification,
  PasswordResetToken,
  GroupMember,
  Designation,
  Permission,
  Role,
  TaskAction,
  TaskCollaborator,
};
