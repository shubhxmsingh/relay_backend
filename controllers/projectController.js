const Project = require('../models/projectModel');

// Get all projects created by the current user
const getProjects = async (req, res) => {
  try {
    const userId = req.user?.userId;
    
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const projects = await Project.getProjectsByUser(userId);
    res.json(projects);
  } catch (error) {
    console.error('Error fetching projects:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get a single project by ID
const getProjectById = async (req, res) => {
  try {
    const projectId = parseInt(req.params.projectId);
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const project = await Project.getProjectById(projectId);
    
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Check if user owns the project
    const isOwner = await Project.isOwner(projectId, userId);
    if (!isOwner) {
      return res.status(403).json({ error: 'Not authorized to view this project' });
    }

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

    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    // Validate required fields
    if (!name || !type) {
      return res.status(400).json({ error: 'Project name and type are required' });
    }

    const projectData = {
      name: name.trim(),
      type: type.trim(),
      department_id: department_id ? parseInt(department_id) : null,
      description: description ? description.trim() : null,
      created_by: userId
    };

    const projectId = await Project.create(projectData);
    const createdProject = await Project.getProjectById(projectId);

    res.status(201).json({
      message: 'Project created successfully',
      project: createdProject
    });
  } catch (error) {
    console.error('Error creating project:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Update a project
const updateProject = async (req, res) => {
  try {
    const projectId = parseInt(req.params.projectId);
    const { name, type, department_id, description } = req.body;
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    // Check if project exists and user owns it
    const isOwner = await Project.isOwner(projectId, userId);
    if (!isOwner) {
      return res.status(403).json({ error: 'Not authorized to update this project' });
    }

    // Validate required fields
    if (!name || !type) {
      return res.status(400).json({ error: 'Project name and type are required' });
    }

    const projectData = {
      name: name.trim(),
      type: type.trim(),
      department_id: department_id ? parseInt(department_id) : null,
      description: description ? description.trim() : null
    };

    await Project.updateProject(projectId, projectData);
    const updatedProject = await Project.getProjectById(projectId);

    res.json({
      message: 'Project updated successfully',
      project: updatedProject
    });
  } catch (error) {
    console.error('Error updating project:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Delete a project
const deleteProject = async (req, res) => {
  try {
    const projectId = parseInt(req.params.projectId);
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    // Check if project exists and user owns it
    const isOwner = await Project.isOwner(projectId, userId);
    if (!isOwner) {
      return res.status(403).json({ error: 'Not authorized to delete this project' });
    }

    await Project.deleteProject(projectId);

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
