// Task data access layer using mssql with parameterized queries
const sql = require('mssql');
const { poolPromise } = require('../db');

const Task = {
    // Insert a new task row and return the created task ID
    async create(taskdata) {
        const {
            title, description, status, TaskType, target_date,
            created_by, assigned_to, department_id, kpi, project, file_attachment
        } = taskdata;
        const pool = await poolPromise;
        const result = await pool.request()
            .input('title', sql.VarChar(255), title)
            .input('description', sql.Text, description)
            .input('status', sql.VarChar(50), status || 'Pending')
            .input('target_date', sql.Date, target_date)
            .input('created_by', sql.Int, created_by)
            .input('assigned_to', sql.Int, assigned_to)
            .input('department_id', sql.Int, department_id)
            .input('kpi', sql.VarChar(100), kpi)
            .input('TaskType', sql.VarChar(100), TaskType)
            .input('project', sql.VarChar(100), project)
            .input('file_attachment', sql.NVarChar(510), file_attachment)
            .query(`INSERT INTO tasks
                (title, description, status, target_date, created_by, assigned_to, department_id, created_at, kpi, TaskType, project, file_attachment)
                OUTPUT INSERTED.id
                VALUES (@title, @description, @status, @target_date, @created_by, @assigned_to, @department_id, GETDATE(), @kpi, @TaskType, @project, @file_attachment)
            `);
        return result.recordset[0].id;
    },

    // List tasks; optionally filter by creator userId
    async showData(userId = null) {
       const pool = await poolPromise;
let result;
if (userId) {
    result = await pool.request()
        .input('created_by', sql.Int, userId)
        .query(`
            SELECT t.*, u.FirstName, u.LastName, u.email
            FROM tasks t
            LEFT JOIN Users u ON t.assigned_to = u.id
            WHERE t.created_by = @created_by
            ORDER BY t.created_at DESC
        `);
} else {
    result = await pool.request()
        .query(`
            SELECT t.*, u.FirstName, u.LastName, u.email
            FROM tasks t
            LEFT JOIN Users u ON t.assigned_to = u.id
            ORDER BY t.created_at DESC
        `);
}
return result.recordset;
    },

    // Google sync methods
    // Persist Google sync metadata (task and calendar IDs)
    async updateGoogleSyncStatus(taskId, syncedToGoogle, googleTaskId = null, googleEventId = null) {
        const pool = await poolPromise;
        await pool.request()
            .input('synced_to_google', sql.Bit, syncedToGoogle)
            .input('google_task_id', sql.NVarChar, googleTaskId)
            .input('google_event_id', sql.NVarChar, googleEventId)
            .input('id', sql.Int, taskId)
            .query(`UPDATE tasks SET 
              synced_to_google = @synced_to_google, 
              google_task_id = @google_task_id, 
              google_event_id = @google_event_id 
              WHERE id = @id`);
    },

    // Fetch a task with assigned user info for integrations
    async getTaskById(taskId) {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('id', sql.Int, taskId)
            .query(`
                SELECT t.*, u.FirstName, u.LastName, u.email, u.google_access_token
                FROM tasks t
                LEFT JOIN Users u ON t.assigned_to = u.id
                WHERE t.id = @id
            `);
        return result.recordset[0];
    },

    // Update task fields by ID
    async updateTask(taskId, taskData) {
        const {
            title, description, status, TaskType, target_date,
            assigned_to, department_id, kpi, project, statusRemark
        } = taskData;
        
        try {
            const pool = await poolPromise;
            
            const result = await pool.request()
                .input('id', sql.Int, taskId)
                .input('title', sql.VarChar(255), title)
                .input('description', sql.Text, description)
                .input('status', sql.VarChar(50), status)
                .input('target_date', sql.Date, target_date)
                .input('assigned_to', sql.Int, assigned_to)
                .input('department_id', sql.Int, department_id || null)
                .input('kpi', sql.VarChar(100), kpi || null)
                .input('TaskType', sql.VarChar(100), TaskType)
                .input('project', sql.VarChar(100), project)
                .input('statusRemark', sql.Text, statusRemark || null)
                .query(`UPDATE tasks SET 
                    title = @title, 
                    description = @description, 
                    status = @status, 
                    target_date = @target_date, 
                    assigned_to = @assigned_to, 
                    department_id = @department_id, 
                    kpi = @kpi, 
                    TaskType = @TaskType, 
                    project = @project,
                    statusRemark = @statusRemark
                    WHERE id = @id
                `);
                
            return result;
        } catch (error) {
            console.error('Error updating task:', error);
            throw error;
        }
    },

    // Hard delete a task by ID
    async deleteTask(taskId) {
        const pool = await poolPromise;
        await pool.request()
            .input('id', sql.Int, taskId)
            .query(`DELETE FROM tasks WHERE id = @id`);
    },

    // Get creator user ID for authorization checks
    async getTaskCreator(taskId) {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('id', sql.Int, taskId)
            .query(`SELECT created_by FROM tasks WHERE id = @id`);
        return result.recordset[0]?.created_by;
    },

    // Clear invalid Google task ID if remote update fails
    async clearInvalidGoogleTaskId(taskId) {
        const pool = await poolPromise;
        await pool.request()
            .input('id', sql.Int, taskId)
            .query(`UPDATE tasks SET google_task_id = NULL WHERE id = @id`);
    },

    // Get all unsynced tasks for a user (tasks that haven't been synced to Google)
    async getUnsyncedTasksByUserId(userId) {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('userId', sql.Int, userId)
            .query(`
                SELECT t.*, u.FirstName, u.LastName, u.email 
                FROM tasks t
                LEFT JOIN Users u ON t.assigned_to = u.id
                WHERE t.assigned_to = @userId 
                AND (t.synced_to_google = 0 OR t.synced_to_google IS NULL)
                AND t.status != 'Completed'
                ORDER BY t.created_at DESC
            `);
        return result.recordset;
    }
};

module.exports = { Task };