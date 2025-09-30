const { Op } = require("sequelize");
const { Role, Permission, Task, Project, User } = require("../models");
const { aggregateScopes } = require("../utils/roleScope");

const normalizeId = (value) =>
  value ? String(value).trim().toLowerCase() : null;

const fetchSubordinateIds = async (userId, depth = 2) => {
  if (!userId) return new Set();

  const resolved = new Set();
  let currentLevel = [userId];

  for (let level = 0; level < depth; level++) {
    if (!currentLevel.length) break;

    const rows = await User.findAll({
      where: {
        [Op.or]: [
          { l1_manager_id: currentLevel },
          { l2_manager_id: currentLevel },
        ],
      },
      attributes: ["id"],
    });

    const nextLevel = [];
    rows.forEach((row) => {
      const candidateId = normalizeId(row?.id);
      if (!candidateId || resolved.has(candidateId)) {
        return;
      }
      resolved.add(candidateId);
      nextLevel.push(row.id);
    });

    currentLevel = nextLevel;
  }

  return resolved;
};

// Middleware to enforce task-level permissions
exports.taskPermission = (action) => async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const actionKey = String(action || "").toLowerCase();

    if (actionKey === "create") {
      const normalizedUserId = normalizeId(userId);
      const roles = await Role.findAll({
        where: { assigned_user_id: userId },
        include: [{ model: Permission, as: "permission", attributes: ["name"] }],
      });

      const scopes = aggregateScopes(roles);
      const body = req.body || {};
      const departmentId = normalizeId(body.department_id || body.departmentId);
      const projectId = normalizeId(body.project_id || body.projectId);
      const assigneeId = normalizeId(body.assigned_to || body.assignedTo);
      const creatorId = normalizeId(body.created_by || body.createdBy);

      const allowed =
        scopes.global.create ||
        (departmentId && scopes.department.create.has(departmentId)) ||
        (projectId && scopes.project.create.has(projectId)) ||
        (assigneeId && scopes.user.create.has(assigneeId)) ||
        (creatorId && scopes.user.create.has(creatorId)) ||
        (assigneeId && assigneeId === normalizedUserId) ||
        (creatorId && creatorId === normalizedUserId);

      if (!allowed) {
        return res.status(403).json({ error: "Forbidden" });
      }

      req.taskPermissionGrant = {
        action: actionKey,
        level: scopes.global.create ? "global" : "scoped",
        scopeMeta: {
          departmentId,
          projectId,
          assigneeId,
        },
      };
      return next();
    }

    const taskId = req.params.taskId;
    if (!taskId) {
      return res.status(400).json({ error: "Task id required" });
    }

    const task = await Task.findByPk(taskId, {
      include: [
        { model: Project, as: "project", attributes: ["id", "department_id"] },
        { model: User, as: "assignee", attributes: ["id", "department_id"] },
      ],
    });
    if (!task) return res.status(404).json({ error: "Task not found" });

    const normalizedUserId = normalizeId(userId);
    const assignerId = normalizeId(task.assigned_by) || normalizeId(task.created_by);
    const assigneeId = normalizeId(task.assigned_to);
    const isDirectAssigner = assignerId && assignerId === normalizedUserId;
    const isDirectAssignee = assigneeId && assigneeId === normalizedUserId;

    // Direct relationships bypass scope checks for allowed actions
    const directAccessAllowed =
      (actionKey === "view" && (isDirectAssigner || isDirectAssignee)) ||
      (actionKey === "edit" && (isDirectAssigner || isDirectAssignee)) ||
      (actionKey === "delete" && isDirectAssigner);

    if (directAccessAllowed) {
      req.taskPermissionGrant = {
        action: actionKey,
        level: "direct",
        relation: isDirectAssigner ? "assigner" : "assignee",
        taskId,
      };
      return next();
    }

    if (actionKey === "view" && assigneeId) {
      const subordinateIds = await fetchSubordinateIds(userId);
      if (subordinateIds.has(assigneeId)) {
        req.taskPermissionGrant = {
          action: actionKey,
          level: "hierarchy",
          relation: "subordinate",
          taskId,
        };
        return next();
      }
    }

    // Load user roles and permissions
    const roles = await Role.findAll({
      where: { assigned_user_id: userId },
      include: [{ model: Permission, as: "permission", attributes: ["name"] }],
    });

    // Check permission and scope
    const scopes = aggregateScopes(roles);
    const taskDepartmentId =
      normalizeId(task.project?.department_id) ||
      normalizeId(task.assignee?.department_id);
    const taskProjectId =
      normalizeId(task.project_id) || normalizeId(task.project?.id);

    let grantMeta = null;
    if (scopes.global[actionKey]) {
      grantMeta = { level: "global" };
    } else if (
      taskDepartmentId &&
      scopes.department[actionKey]?.has(taskDepartmentId)
    ) {
      grantMeta = { level: "department", scopeId: taskDepartmentId };
    } else if (
      taskProjectId &&
      scopes.project[actionKey]?.has(taskProjectId)
    ) {
      grantMeta = { level: "project", scopeId: taskProjectId };
    } else if (
      assigneeId &&
      scopes.user[actionKey]?.has(assigneeId)
    ) {
      grantMeta = { level: "user", scopeId: assigneeId, relation: "assignee" };
    } else if (
      assignerId &&
      scopes.user[actionKey]?.has(assignerId)
    ) {
      grantMeta = { level: "user", scopeId: assignerId, relation: "assigner" };
    }

    if (!grantMeta) {
      return res.status(403).json({ error: "Forbidden" });
    }

    req.taskPermissionGrant = {
      action: actionKey,
      ...grantMeta,
      taskId,
    };
    return next();
  } catch (err) {
    console.error("Authorization error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
};
