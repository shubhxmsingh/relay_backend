const { User, Role, Permission, Department } = require("../models");
const { aggregateScopes } = require("../utils/roleScope");
const { collectSubordinateMap } = require("../utils/hierarchy");

const isSuperAdmin = (scopeMatrix = {}) => {
  if (!scopeMatrix.global) return false;
  return ["view", "create", "edit", "delete"].every((key) =>
    Boolean(scopeMatrix.global[key])
  );
};

// Get list of assignable users for the authenticated requester
exports.getUsers = async (req, res) => {
  try {
    const requesterId = req.user?.userId || req.user?.id;
    if (!requesterId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const baseAttributes = [
      "id",
      "first_name",
      "last_name",
      "email",
      "department_id",
    ];

    const baseInclude = [
      { model: Department, as: "department", attributes: ["id", "name"] },
    ];

    const roles = await Role.findAll({
      where: { assigned_user_id: requesterId },
      include: [{ model: Permission, as: "permission", attributes: ["name"] }],
    });

    const scopeMatrix = aggregateScopes(roles);
    if (isSuperAdmin(scopeMatrix)) {
      const users = await User.findAll({
        attributes: baseAttributes,
        include: baseInclude,
        order: [
          ["first_name", "ASC"],
          ["last_name", "ASC"],
        ],
      });
      return res.json(
        users.map((u) => ({ ...u.toJSON(), hierarchyLevel: null }))
      );
    }

    const subordinateMap = await collectSubordinateMap(requesterId, 2);
    if (!subordinateMap.size) {
      return res.json([]);
    }

    const subordinateIds = Array.from(subordinateMap.keys());
    const users = await User.findAll({
      where: { id: subordinateIds },
      attributes: baseAttributes,
      include: baseInclude,
      order: [
        ["first_name", "ASC"],
        ["last_name", "ASC"],
      ],
    });

    const response = users.map((user) => ({
      ...user.toJSON(),
      hierarchyLevel: subordinateMap.get(String(user.id)) || null,
    }));

    return res.json(response);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
};
