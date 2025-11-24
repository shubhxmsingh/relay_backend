const { Project } = require("../models");

// Get list of all projects
exports.getProjectsList = async (req, res) => {
  try {
    const projects = await Project.findAll({
      attributes: ["id", "name"],
      order: [["name", "ASC"]],
    });
    res.json(projects);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
};
