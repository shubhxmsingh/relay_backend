const { Department } = require("../models");

// Get list of all departments
exports.getDepartments = async (req, res) => {
  try {
    const departments = await Department.findAll({
      attributes: ["id", "name"],
      order: [["name", "ASC"]],
    });
    res.json(departments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
};
