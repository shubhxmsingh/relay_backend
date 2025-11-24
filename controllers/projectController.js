const {
  Project,
  Department,
  User,
  Notification,
  ProjectMember,
} = require("../models");

// Get all projects created by the current user
const getProjects = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId)
      return res.status(401).json({ error: "User not authenticated" });

    const [ownedProjects, userWithProjects] = await Promise.all([
      Project.findAll({
        where: { created_by: userId },
        include: [
          {
            model: Department,
            as: "department",
            attributes: ["id", "name"],
          },
          {
            model: User,
            as: "creator",
            attributes: ["id", "first_name", "last_name", "email"],
          },
        ],
        order: [["created_at", "DESC"]],
      }),
      User.findByPk(userId, {
        include: [
          {
            model: Project,
            as: "projects",
            include: [
              {
                model: Department,
                as: "department",
                attributes: ["id", "name"],
              },
              {
                model: User,
                as: "creator",
                attributes: ["id", "first_name", "last_name", "email"],
              },
            ],
          },
        ],
      }),
    ]);

    const membershipProjects = userWithProjects?.projects || [];
    const projectMap = new Map();

    ownedProjects.forEach((project) => {
      const json = project.toJSON();
      projectMap.set(json.id, {
        ...json,
        ownerName: json.creator
          ? `${json.creator.first_name || ""} ${
              json.creator.last_name || ""
            }`.trim()
          : null,
        isOwner: true,
        membershipRole: "owner",
        membershipJoinedAt: null,
      });
    });

    membershipProjects.forEach((project) => {
      const json = project.toJSON();
      const existing = projectMap.get(json.id);
      const joinedAt = json.ProjectMember?.added_at || null;

      const normalized = {
        ...json,
        ownerName:
          json.creator &&
          `${json.creator.first_name || ""} ${
            json.creator.last_name || ""
          }`.trim(),
        isOwner: existing ? existing.isOwner : json.created_by === userId,
        membershipRole: existing
          ? existing.isOwner
            ? "owner"
            : "member"
          : "member",
        membershipJoinedAt: existing?.membershipJoinedAt || joinedAt,
      };

      delete normalized.ProjectMember;

      projectMap.set(json.id, normalized);
    });

    const combined = Array.from(projectMap.values()).sort((a, b) => {
      const left = new Date(a.created_at || a.createdAt || 0).getTime();
      const right = new Date(b.created_at || b.createdAt || 0).getTime();
      return right - left;
    });

    res.json(combined);
  } catch (error) {
    console.error("Error fetching projects:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Get a single project by ID
const getProjectById = async (req, res) => {
  try {
    const projectId = req.params.projectId;
    const userId = req.user?.userId;
    if (!userId)
      return res.status(401).json({ error: "User not authenticated" });

    const project = await Project.findOne({
      where: { id: projectId, created_by: userId },
      include: [
        { model: Department, as: "department", attributes: ["id", "name"] },
      ],
    });

    if (!project) return res.status(404).json({ error: "Project not found" });
    res.json(project);
  } catch (error) {
    console.error("Error fetching project:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Create a new project
const createProject = async (req, res) => {
  try {
    const { name, department_id, description } = req.body;
    const userId = req.user?.userId;
    if (!userId)
      return res.status(401).json({ error: "User not authenticated" });
    if (!name)
      return res.status(400).json({ error: "Project name is required" });

    const project = await Project.create({
      name: String(name).trim(),
      department_id: department_id || null,
      description: description ? String(description).trim() : null,
      created_by: userId,
    });

    const createdProject = await Project.findByPk(project.id, {
      include: [
        { model: Department, as: "department", attributes: ["id", "name"] },
      ],
    });

    try {
      await ProjectMember.findOrCreate({
        where: {
          project_id: project.id,
          user_id: userId,
        },
      });
    } catch (membershipError) {
      console.warn(
        "Failed to ensure project membership for creator:",
        membershipError.message
      );
    }
    // Notify creator
    try {
      await Notification.create({
        user_id: userId,
        type: "project_created",
        title: "New project created",
        message: `Project "${project.name}" has been created.`,
        metadata: JSON.stringify({
          projectId: project.id,
          projectName: project.name,
        }),
      });
    } catch (e) {
      console.warn("Notification (project_created) failed:", e.message);
    }
    res.status(201).json({
      message: "Project created successfully",
      project: createdProject,
    });
  } catch (error) {
    console.error("Error creating project:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Update a project
const updateProject = async (req, res) => {
  try {
    const projectId = req.params.projectId;
    const { name, department_id, description } = req.body;
    const userId = req.user?.userId;
    if (!userId)
      return res.status(401).json({ error: "User not authenticated" });
    if (!name)
      return res.status(400).json({ error: "Project name is required" });

    const project = await Project.findOne({
      where: { id: projectId, created_by: userId },
    });
    if (!project)
      return res
        .status(403)
        .json({ error: "Not authorized to update this project" });

    await project.update({
      name: String(name).trim(),
      department_id: department_id || null,
      description: description ? String(description).trim() : null,
    });

    const updatedProject = await Project.findByPk(projectId, {
      include: [
        { model: Department, as: "department", attributes: ["id", "name"] },
      ],
    });
    // Notify updater
    try {
      await Notification.create({
        user_id: userId,
        type: "project_updated",
        title: "Project updated",
        message: `Project "${updatedProject.name}" has been updated.`,
        metadata: JSON.stringify({
          projectId: projectId,
          projectName: updatedProject.name,
        }),
      });
    } catch (e) {
      console.warn("Notification (project_updated) failed:", e.message);
    }
    res.json({
      message: "Project updated successfully",
      project: updatedProject,
    });
  } catch (error) {
    console.error("Error updating project:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Delete a project
const deleteProject = async (req, res) => {
  try {
    const projectId = req.params.projectId;
    const userId = req.user?.userId;
    if (!userId)
      return res.status(401).json({ error: "User not authenticated" });

    // Fetch project name before deletion
    const proj = await Project.findByPk(projectId);
    const projName = proj?.name;
    const deleted = await Project.destroy({
      where: { id: projectId, created_by: userId },
    });
    if (!deleted)
      return res
        .status(403)
        .json({ error: "Not authorized to delete this project" });
    // Notify deleter
    try {
      await Notification.create({
        user_id: userId,
        type: "project_deleted",
        title: "Project deleted",
        message: `Project "${projName}" has been deleted.`,
        metadata: JSON.stringify({
          projectId: projectId,
          projectName: projName,
        }),
      });
    } catch (e) {
      console.warn("Notification (project_deleted) failed:", e.message);
    }
    res.json({ message: "Project deleted successfully" });
  } catch (error) {
    console.error("Error deleting project:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

module.exports = {
  getProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
};
