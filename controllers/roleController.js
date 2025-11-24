const { Role, Permission, Department, Project, User } = require("../models");
const sequelize = require("../config/sequelize");
const { aggregateScopes } = require("../utils/roleScope");
const { collectSubordinateMap } = require("../utils/hierarchy");

const SCOPE_DEFINITIONS = {
  department: {
    column: "department_id",
    requiresTarget: true,
    validate: async (targetId) => {
      if (!targetId) return null;
      return Department.findByPk(targetId);
    },
  },
  project: {
    column: "project_id",
    requiresTarget: true,
    validate: async (targetId) => {
      if (!targetId) return null;
      return Project.findByPk(targetId);
    },
  },
  user: {
    column: "managed_user_id",
    requiresTarget: true,
    validate: async (targetId) => {
      if (!targetId) return null;
      return User.findByPk(targetId);
    },
  },
  global: {
    column: null,
    requiresTarget: false,
    validate: async () => true,
  },
};

// Assign roles to a user for department or project scope
exports.assignRole = async (req, res) => {
  try {
    const { selectedUser, roleType, targetId, permissions, roleName } =
      req.body;
    const actorId = req.user?.userId || req.user?.id;

    if (!actorId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    if (!selectedUser || !roleType || !permissions) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    const user = await User.findByPk(selectedUser);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const scope = SCOPE_DEFINITIONS[roleType];
    if (!scope) {
      return res.status(400).json({ message: "Unsupported role type" });
    }

    // Load requester roles to determine capabilities
    const actorRoles = await Role.findAll({
      where: { assigned_user_id: actorId },
      include: [{ model: Permission, as: "permission", attributes: ["name"] }],
    });
    const scopeMatrix = aggregateScopes(actorRoles);
    const actorIsSuperAdmin = ["view", "create", "edit", "delete"].every(
      (perm) => Boolean(scopeMatrix.global?.[perm])
    );
    const actorRoleNames = new Set(actorRoles.map((role) => role?.name));
    const actorIsDepartmentManager = actorRoleNames.has("department_manager");
    const actorIsProjectManager = actorRoleNames.has("project_manager");
    const actorCanAssignRoles =
      actorIsSuperAdmin || actorIsDepartmentManager || actorIsProjectManager;

    if (!actorCanAssignRoles) {
      return res
        .status(403)
        .json({ message: "You are not authorized to assign roles." });
    }

    // Enforce hierarchical restriction: only assign to subordinates unless super admin
    const normalizedSelectedUser = String(selectedUser);
    if (!actorIsSuperAdmin) {
      const subordinateMap = await collectSubordinateMap(actorId, 2);
      if (!subordinateMap.has(normalizedSelectedUser)) {
        return res
          .status(403)
          .json({ message: "You can only assign roles to your reports." });
      }
    }

    let sanitizedTargetId =
      typeof targetId === "string" ? targetId.trim() : targetId;
    if (roleType === "user" && !sanitizedTargetId) {
      sanitizedTargetId = String(actorId);
    }

    if (scope.requiresTarget && !sanitizedTargetId) {
      return res
        .status(400)
        .json({ message: "Target identifier required for this role type" });
    }

    const targetRecord = await scope.validate(sanitizedTargetId);
    if (scope.requiresTarget && !targetRecord) {
      return res.status(404).json({ message: "Target resource not found" });
    }

    const permissionEntries = Object.entries(permissions || {}).filter(
      ([_, value]) => Boolean(value)
    );
    if (!permissionEntries.length) {
      return res
        .status(400)
        .json({ message: "Select at least one permission to grant" });
    }

    const permissionNames = permissionEntries.map(([key]) => key);
    const permissionRecords = await Permission.findAll({
      where: { name: permissionNames },
    });
    if (!permissionRecords.length) {
      return res.status(400).json({ message: "No matching permissions found" });
    }

    if (permissionRecords.length !== permissionNames.length) {
      const missing = permissionNames.filter(
        (name) => !permissionRecords.some((record) => record.name === name)
      );
      return res
        .status(400)
        .json({
          message: `Unknown permissions requested: ${missing.join(", ")}`,
        });
    }

    const requestedRoleName =
      roleName || `${roleType}_${permissionNames.join("_")}`;

    if (
      !actorIsSuperAdmin &&
      ["super_admin", "department_manager", "project_manager"].includes(
        requestedRoleName
      )
    ) {
      return res
        .status(403)
        .json({ message: "You cannot assign this role type." });
    }

    // Enforce scope-based permission requirements for non super-admins
    const normalizedTargetId = scope.column ? sanitizedTargetId : null;
    const hasGlobalEdit = Boolean(
      scopeMatrix.global?.edit || scopeMatrix.global?.create
    );

    if (!actorIsSuperAdmin) {
      if (roleType === "global") {
        return res
          .status(403)
          .json({ message: "Only super admins can assign global roles." });
      }

      if (roleType === "department") {
        const targetKey = normalizedTargetId
          ? String(normalizedTargetId)
          : null;
        const canManageDepartment =
          hasGlobalEdit ||
          (targetKey &&
            (scopeMatrix.department.edit?.has(targetKey) ||
              scopeMatrix.department.create?.has(targetKey)));
        if (!canManageDepartment) {
          return res
            .status(403)
            .json({
              message:
                "You do not have permission to assign roles for this department.",
            });
        }
      }

      if (roleType === "project") {
        const targetKey = normalizedTargetId
          ? String(normalizedTargetId)
          : null;
        const canManageProject =
          hasGlobalEdit ||
          (targetKey &&
            (scopeMatrix.project.edit?.has(targetKey) ||
              scopeMatrix.project.create?.has(targetKey)));
        if (!canManageProject) {
          return res
            .status(403)
            .json({
              message:
                "You do not have permission to assign roles for this project.",
            });
        }
      }

      if (roleType === "user") {
        if (requestedRoleName !== "manager_delegate") {
          return res
            .status(403)
            .json({ message: "You cannot assign this user-level role." });
        }
        if (!actorIsDepartmentManager) {
          return res
            .status(403)
            .json({
              message:
                "Only department managers can delegate management access.",
            });
        }
        if (String(sanitizedTargetId) !== String(actorId)) {
          return res
            .status(403)
            .json({ message: "Delegated access must target yourself." });
        }
      }
    }

    let delegatedDepartmentIds = null;
    if (roleType === "user" && requestedRoleName === "manager_delegate") {
      const managerDepartments = new Set(
        actorRoles
          .filter(
            (role) => role?.name === "department_manager" && role?.department_id
          )
          .map((role) => String(role.department_id))
      );

      if (!managerDepartments.size) {
        const actorRecord = await User.findByPk(actorId, {
          attributes: ["department_id"],
        });
        if (actorRecord?.department_id) {
          managerDepartments.add(String(actorRecord.department_id));
        }
      }

      if (!managerDepartments.size && !actorIsSuperAdmin) {
        return res
          .status(400)
          .json({
            message: "Unable to determine department scope for delegation.",
          });
      }

      delegatedDepartmentIds = managerDepartments.size
        ? Array.from(managerDepartments)
        : [null];
    }

    const baseWhere = { assigned_user_id: selectedUser };
    if (scope.column) {
      baseWhere[scope.column] = normalizedTargetId;
    } else {
      baseWhere.department_id = null;
      baseWhere.project_id = null;
      baseWhere.managed_user_id = null;
    }

    const tx = await sequelize.transaction();
    try {
      await Role.destroy({ where: baseWhere, transaction: tx });

      const created = [];

      if (roleType === "user" && requestedRoleName === "manager_delegate") {
        for (const permission of permissionRecords) {
          for (const deptId of delegatedDepartmentIds || [null]) {
            const record = {
              name: requestedRoleName,
              permission_id: permission.id,
              assigned_user_id: selectedUser,
              department_id: deptId,
              project_id: null,
              managed_user_id: sanitizedTargetId,
            };
            const role = await Role.create(record, { transaction: tx });
            created.push(role);
          }
        }
      } else {
        for (const permission of permissionRecords) {
          const record = {
            name: requestedRoleName,
            permission_id: permission.id,
            assigned_user_id: selectedUser,
            department_id:
              scope.column === "department_id" ? normalizedTargetId : null,
            project_id:
              scope.column === "project_id" ? normalizedTargetId : null,
            managed_user_id:
              scope.column === "managed_user_id" ? normalizedTargetId : null,
          };
          const role = await Role.create(record, { transaction: tx });
          created.push(role);
        }
      }

      await tx.commit();
      return res.json({ message: "Roles assigned", roles: created });
    } catch (err) {
      await tx.rollback();
      throw err;
    }
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ message: "Server error", error: err.message });
  }
};

// List all roles
exports.listRoles = async (req, res) => {
  try {
    const roles = await Role.findAll({
      include: [
        { model: Permission, as: "permission", attributes: ["name"] },
        {
          model: User,
          as: "assignee",
          attributes: ["id", "first_name", "last_name"],
        },
        { model: Department, as: "departmentRole", attributes: ["id", "name"] },
        { model: Project, as: "projectRole", attributes: ["id", "name"] },
      ],
    });
    res.json(roles);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
};

// Get roles for specific user
exports.getUserRoles = async (req, res) => {
  try {
    const { userId } = req.params;
    const roles = await Role.findAll({
      where: { assigned_user_id: userId },
      include: [
        { model: Permission, as: "permission", attributes: ["name"] },
        { model: Department, as: "departmentRole", attributes: ["id", "name"] },
        { model: Project, as: "projectRole", attributes: ["id", "name"] },
      ],
    });
    res.json(roles);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
};
