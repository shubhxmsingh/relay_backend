const { Project, Department, User } = require('../sequelize-models');

// Get all projects created by the current user
const getProjects = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: 'User not authenticated' });

    const projects = await Project.findAll({
      where: { created_by: userId },
      include: [{ model: Department, as: 'department', attributes: ['id','name'] }],
      order: [['created_at','DESC']]
    });
    res.json(projects);
  } catch (error) {
    console.error('Error fetching projects:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get a single project by ID
const getProjectById = async (req, res) => {
  try {
    const projectId = req.params.projectId;
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: 'User not authenticated' });

    const project = await Project.findOne({
      where: { id: projectId, created_by: userId },
      include: [{ model: Department, as: 'department', attributes: ['id','name'] }]
    });

    if (!project) return res.status(404).json({ error: 'Project not found' });
    res.json(project);
  } catch (error) {
    console.error('Error fetching project:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Create a new project
const createProject = async (req, res) => {
  try {
    const { name, type, department_id, description } = req.body;
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: 'User not authenticated' });
    if (!name || !type) return res.status(400).json({ error: 'Project name and type are required' });

    const project = await Project.create({
      name: String(name).trim(),
      type: String(type).trim(),
      department_id: department_id || null,
      description: description ? String(description).trim() : null,
      created_by: userId,
    });

    const createdProject = await Project.findByPk(project.id, { include: [{ model: Department, as: 'department', attributes: ['id','name'] }] });
    res.status(201).json({ message: 'Project created successfully', project: createdProject });
  } catch (error) {
    console.error('Error creating project:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Update a project
const updateProject = async (req, res) => {
  try {
    const projectId = req.params.projectId;
    const { name, type, department_id, description } = req.body;
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: 'User not authenticated' });
    if (!name || !type) return res.status(400).json({ error: 'Project name and type are required' });

    const project = await Project.findOne({ where: { id: projectId, created_by: userId } });
    if (!project) return res.status(403).json({ error: 'Not authorized to update this project' });

    await project.update({
      name: String(name).trim(),
      type: String(type).trim(),
      department_id: department_id || null,
      description: description ? String(description).trim() : null,
    });

    const updatedProject = await Project.findByPk(projectId, { include: [{ model: Department, as: 'department', attributes: ['id','name'] }] });
    res.json({ message: 'Project updated successfully', project: updatedProject });
  } catch (error) {
    console.error('Error updating project:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Delete a project
const deleteProject = async (req, res) => {
  try {
    const projectId = req.params.projectId;
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: 'User not authenticated' });

    const deleted = await Project.destroy({ where: { id: projectId, created_by: userId } });
    if (!deleted) return res.status(403).json({ error: 'Not authorized to delete this project' });
    res.json({ message: 'Project deleted successfully' });
  } catch (error) {
    console.error('Error deleting project:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  getProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject
};
