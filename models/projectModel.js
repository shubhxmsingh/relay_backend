const { sql, poolPromise } = require('../db');

const Project = {
    // Create a new project
    async create(projectData) {
        const { name, type, department_id, description, created_by } = projectData;
        
        try {
            const pool = await poolPromise;
            const result = await pool.request()
                .input('name', sql.VarChar(255), name)
                .input('type', sql.VarChar(100), type)
                .input('department_id', sql.Int, department_id || null)
                .input('description', sql.Text, description || null)
                .input('created_by', sql.Int, created_by)
                .query(`
                    INSERT INTO projects (name, type, department_id, description, created_by, created_at, updated_at)
                    OUTPUT INSERTED.id
                    VALUES (@name, @type, @department_id, @description, @created_by, GETDATE(), GETDATE())
                `);
            
            return result.recordset[0].id;
        } catch (error) {
            console.error('Error creating project:', error);
            throw error;
        }
    },

    // Get all projects created by a specific user
    async getProjectsByUser(userId) {
        try {
            const pool = await poolPromise;
            const result = await pool.request()
                .input('created_by', sql.Int, userId)
                .query(`
                    SELECT 
                        p.id,
                        p.name,
                        p.type,
                        p.department_id,
                        p.description,
                        p.created_by,
                        p.created_at,
                        p.updated_at,
                        d.name as department_name
                    FROM projects p
                    LEFT JOIN departments d ON p.department_id = d.id
                    WHERE p.created_by = @created_by
                    ORDER BY p.created_at DESC
                `);
            
            return result.recordset;
        } catch (error) {
            console.error('Error fetching projects by user:', error);
            throw error;
        }
    },

    // Get a single project by ID
    async getProjectById(projectId) {
        try {
            const pool = await poolPromise;
            const result = await pool.request()
                .input('id', sql.Int, projectId)
                .query(`
                    SELECT 
                        p.id,
                        p.name,
                        p.type,
                        p.department_id,
                        p.description,
                        p.created_by,
                        p.created_at,
                        p.updated_at,
                        d.name as department_name
                    FROM projects p
                    LEFT JOIN departments d ON p.department_id = d.id
                    WHERE p.id = @id
                `);
            
            return result.recordset[0];
        } catch (error) {
            console.error('Error fetching project by ID:', error);
            throw error;
        }
    },

    // Update a project
    async updateProject(projectId, projectData) {
        const { name, type, department_id, description } = projectData;
        
        try {
            const pool = await poolPromise;
            await pool.request()
                .input('id', sql.Int, projectId)
                .input('name', sql.VarChar(255), name)
                .input('type', sql.VarChar(100), type)
                .input('department_id', sql.Int, department_id || null)
                .input('description', sql.Text, description || null)
                .query(`
                    UPDATE projects 
                    SET 
                        name = @name,
                        type = @type,
                        department_id = @department_id,
                        description = @description,
                        updated_at = GETDATE()
                    WHERE id = @id
                `);
        } catch (error) {
            console.error('Error updating project:', error);
            throw error;
        }
    },

    // Delete a project
    async deleteProject(projectId) {
        try {
            const pool = await poolPromise;
            await pool.request()
                .input('id', sql.Int, projectId)
                .query('DELETE FROM projects WHERE id = @id');
        } catch (error) {
            console.error('Error deleting project:', error);
            throw error;
        }
    },

    // Check if user owns the project
    async isOwner(projectId, userId) {
        try {
            const pool = await poolPromise;
            const result = await pool.request()
                .input('id', sql.Int, projectId)
                .input('created_by', sql.Int, userId)
                .query('SELECT id FROM projects WHERE id = @id AND created_by = @created_by');
            
            return result.recordset.length > 0;
        } catch (error) {
            console.error('Error checking project ownership:', error);
            throw error;
        }
    }
};

module.exports = Project;

