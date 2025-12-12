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
const YesNo = require("./YesNo");
const TaskActionAttachment = require("./TaskActionAttachment");
const TaskDelegation = require("./TaskDelegation");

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
Task.belongsTo(User, { foreignKey: "delegated_by", as: "delegator" });
Task.belongsTo(User, { foreignKey: "delegated_to", as: "delegatee" });
Task.belongsTo(Task, {
  foreignKey: "delegation_parent_id",
  as: "delegationParent",
});
Task.belongsTo(Project, { foreignKey: "project_id", as: "project" });
Task.hasMany(Task, {
  foreignKey: "delegation_parent_id",
  as: "delegatedChildren",
});
Project.belongsTo(User, { foreignKey: "created_by", as: "creator" });
// Task actions
TaskAction.belongsTo(Task, { foreignKey: "task_id", as: "task" });
TaskAction.belongsTo(User, { foreignKey: "user_id", as: "user" });
// Add reverse association for Task actions
Task.hasMany(TaskAction, { foreignKey: "task_id", as: "actions" });
TaskAction.hasMany(TaskActionAttachment, {
  foreignKey: "task_action_id",
  as: "attachments",
});
TaskActionAttachment.belongsTo(TaskAction, {
  foreignKey: "task_action_id",
  as: "action",
});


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
// Hierarchical user management
User.belongsTo(User, { foreignKey: "l1_manager_id", as: "l1Manager" });
User.belongsTo(User, { foreignKey: "l2_manager_id", as: "l2Manager" });
User.hasMany(User, { foreignKey: "l1_manager_id", as: "subordinates1" });
User.hasMany(User, { foreignKey: "l2_manager_id", as: "subordinates2" });

// Role and Permission associations
Permission.hasMany(Role, { foreignKey: "permission_id", as: "roles" });
Role.belongsTo(Permission, { foreignKey: "permission_id", as: "permission" });

// Role assigned to user
Role.belongsTo(User, { foreignKey: "assigned_user_id", as: "assignee" });
User.hasMany(Role, { foreignKey: "assigned_user_id", as: "assignedRoles" });

// Role managed user relationship
Role.belongsTo(User, { foreignKey: "managed_user_id", as: "manager" });
User.hasMany(Role, { foreignKey: "managed_user_id", as: "managedRoles" });

// Role scoped to department and project
Role.belongsTo(Department, {
  foreignKey: "department_id",
  as: "departmentRole",
});
Department.hasMany(Role, {
  foreignKey: "department_id",
  as: "departmentRoles",
});
Role.belongsTo(Project, { foreignKey: "project_id", as: "projectRole" });
Project.hasMany(Role, { foreignKey: "project_id", as: "projectRoles" });

Task.hasMany(TaskDelegation, { foreignKey: "task_id", as: "delegations" });
User.hasMany(TaskDelegation, { foreignKey: "delegated_by", as: "delegatedTasks" });
User.hasMany(TaskDelegation, { foreignKey: "delegated_to", as: "receivedDelegations" });

TaskDelegation.belongsTo(Task, { foreignKey: "task_id", as: "task" });
TaskDelegation.belongsTo(User, { foreignKey: "delegated_by", as: "delegator" });
TaskDelegation.belongsTo(User, { foreignKey: "delegated_to", as: "delegatee" });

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
  TaskActionAttachment,
  TaskCollaborator,
  TaskDelegation,
  YesNo,
};
