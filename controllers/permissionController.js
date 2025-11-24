const { Permission } = require("../models");

// Get list of all permissions
exports.getPermissions = async (req, res) => {
  try {
    const perms = await Permission.findAll({
      attributes: ["id", "name"],
      order: [["name", "ASC"]],
    });
    res.json(perms);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
};
