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
        include: [
          { model: Permission, as: "permission", attributes: ["name"] },
        ],
      });

      const scopes = aggregateScopes(roles);
      const body = req.body || {};
      const departmentId = normalizeId(body.department_id || body.departmentId);
      const projectId = normalizeId(body.project_id || body.projectId);
      const assigneeId = normalizeId(body.assigned_to || body.assignedTo);
      const creatorId = normalizeId(body.created_by || body.createdBy);

      let allowed = false;
      let grantMeta = null;

      const markGrant = (meta) => {
        if (!allowed && meta) {
          allowed = true;
          grantMeta = meta;
        }
      };

      markGrant(scopes.global.create ? { level: "global" } : null);

      if (
        !allowed &&
        departmentId &&
        scopes.department?.create?.has(departmentId)
      ) {
        markGrant({ level: "department", scopeMeta: { departmentId } });
      }

      if (!allowed && projectId && scopes.project?.create?.has(projectId)) {
        markGrant({ level: "project", scopeMeta: { projectId } });
      }

      if (!allowed && assigneeId && scopes.user?.create?.has(assigneeId)) {
        markGrant({
          level: "user",
          scopeMeta: { assigneeId },
          relation: "assignee",
        });
      }

      if (!allowed && creatorId && scopes.user?.create?.has(creatorId)) {
        markGrant({
          level: "user",
          scopeMeta: { creatorId },
          relation: "creator",
        });
      }

      if (!allowed && assigneeId && assigneeId === normalizedUserId) {
        markGrant({
          level: "user",
          scopeMeta: { assigneeId },
          relation: "self",
        });
      }

      if (!allowed && creatorId && creatorId === normalizedUserId) {
        markGrant({
          level: "user",
          scopeMeta: { creatorId },
          relation: "self",
        });
      }

      if (!allowed && body.tasks) {
        let tasksArray = [];
        if (Array.isArray(body.tasks)) {
          tasksArray = body.tasks;
        } else if (typeof body.tasks === "string") {
          try {
            const parsed = JSON.parse(body.tasks);
            if (Array.isArray(parsed)) tasksArray = parsed;
          } catch (e) {
            tasksArray = [];
          }
        }

        if (tasksArray.length > 0) {
          const candidateAssigneeIds = new Set();
          const candidateDepartmentIds = new Set();
          const candidateProjectIds = new Set();

          await Promise.all(
            tasksArray.map(async (task) => {
              if (!task || typeof task !== "object") return;

              const rawAssignee =
                task.assigned_to_id ??
                task.assigned_to ??
                task.assignee_id ??
                task.assigneeId;

              if (rawAssignee) {
                let resolvedId = null;
                const rawAssigneeStr = String(rawAssignee).trim();
                if (!rawAssigneeStr) {
                  resolvedId = null;
                } else if (/^[0-9]+$/.test(rawAssigneeStr)) {
                  resolvedId = normalizeId(rawAssigneeStr);
                } else if (rawAssigneeStr.includes("@")) {
                  const user = await User.findOne({
                    where: { email: rawAssigneeStr },
                    attributes: ["id"],
                  });
                  if (user) resolvedId = normalizeId(user.id);
                } else {
                  const parts = rawAssigneeStr.split(/\s+/);
                  if (parts.length) {
                    const [first, ...rest] = parts;
                    const last = rest.join(" ") || null;
                    const where = last
                      ? { first_name: first, last_name: last }
                      : { first_name: first };
                    const user = await User.findOne({
                      where,
                      attributes: ["id"],
                    });
                    if (user) resolvedId = normalizeId(user.id);
                  }
                }

                if (resolvedId) {
                  candidateAssigneeIds.add(resolvedId);
                }
              }

              const rawDepartment =
                task.department_id ?? task.departmentId ?? task.department;
              if (rawDepartment) {
                const rawDepartmentStr = String(rawDepartment).trim();
                if (/^[0-9]+$/.test(rawDepartmentStr)) {
                  candidateDepartmentIds.add(normalizeId(rawDepartmentStr));
                }
              }

              const rawProject =
                task.project_id ?? task.projectId ?? task.project;
              if (rawProject) {
                const rawProjectStr = String(rawProject).trim();
                if (/^[0-9]+$/.test(rawProjectStr)) {
                  candidateProjectIds.add(normalizeId(rawProjectStr));
                }
              }
            })
          );

          const subordinateIds = await fetchSubordinateIds(userId);

          const assigneeAllowed =
            candidateAssigneeIds.size === 0 ||
            [...candidateAssigneeIds].every(
              (id) =>
                scopes.user?.create?.has(id) ||
                subordinateIds.has(id) ||
                id === normalizedUserId
            );

          const departmentAllowed =
            candidateDepartmentIds.size === 0 ||
            [...candidateDepartmentIds].every((id) =>
              scopes.department?.create?.has(id)
            );

          const projectAllowed =
            candidateProjectIds.size === 0 ||
            [...candidateProjectIds].every((id) =>
              scopes.project?.create?.has(id)
            );

          if (assigneeAllowed && departmentAllowed && projectAllowed) {
            markGrant({
              level: "bulk-upload",
              scopeMeta: {
                assigneeIds: [...candidateAssigneeIds],
                departmentIds: [...candidateDepartmentIds],
                projectIds: [...candidateProjectIds],
              },
            });
          }
        }

        if (
          !allowed &&
          !departmentId &&
          !projectId &&
          !assigneeId &&
          !creatorId
        ) {
          const hasAnyScope =
            scopes.global.create ||
            (scopes.user?.create && scopes.user.create.size > 0) ||
            (scopes.department?.create && scopes.department.create.size > 0) ||
            (scopes.project?.create && scopes.project.create.size > 0);

          if (hasAnyScope) {
            markGrant({
              level: "bulk-upload",
              scopeMeta: { inferred: true },
            });
          }
        }
      }

      if (!allowed) {
        return res.status(403).json({ error: "Forbidden" });
      }

      req.taskPermissionGrant = {
        action: actionKey,
        level: grantMeta?.level || (scopes.global.create ? "global" : "scoped"),
        scopeMeta: grantMeta?.scopeMeta || {
          departmentId,
          projectId,
          assigneeId,
        },
        relation: grantMeta?.relation,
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
    const assignerId =
      normalizeId(task.assigned_by) || normalizeId(task.created_by);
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
    } else if (taskProjectId && scopes.project[actionKey]?.has(taskProjectId)) {
      grantMeta = { level: "project", scopeId: taskProjectId };
    } else if (assigneeId && scopes.user[actionKey]?.has(assigneeId)) {
      grantMeta = { level: "user", scopeId: assigneeId, relation: "assignee" };
    } else if (assignerId && scopes.user[actionKey]?.has(assignerId)) {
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
