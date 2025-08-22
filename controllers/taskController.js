// Task controller: handles CRUD, listing, bulk upload and Google sync flows
const { Task } = require('../models/taskModels');
const { sql, poolPromise } = require('../db');
const GoogleService = require('../services/googleService');
const { sendOTPEmail, sendTaskAssignmentEmail } = require('../utils/email');
const { User } = require('../models/userModel');
const XLSX = require('xlsx');

// Create a task and optionally sync to Google for the assigned user
const createTask = async (req, res) => {
    const {
        title, description, status, target_date,
        created_by, assigned_to, department_id,
        kpi, TaskType, project
    } = req.body;

    const file_attachment = req.file ? req.file.filename : null;

    try {
        // Create task in database
        await Task.create({
            title, description, status, target_date,
            created_by, assigned_to, department_id,
            kpi, TaskType, project, file_attachment
        });

        // Get the created task to sync to Google
        const tasks = await Task.showData(created_by);
        const createdTask = tasks.find(task => 
            task.title === title && 
            task.assigned_to === parseInt(assigned_to)
        );

        // Send assignment email if assigned_to exists
        if (createdTask && assigned_to) {
            // Get assigned user and creator details
            const assignedUser = await User.findById(assigned_to);
            const creatorUser = await User.findById(created_by);
            if (assignedUser && assignedUser.email) {
                const mailDetails = {
                    taskName: createdTask.title,
                    targetDate: createdTask.target_date ? new Date(createdTask.target_date).toLocaleDateString() : '-',
                    assignedBy: creatorUser ? `${creatorUser.FirstName} ${creatorUser.LastName}` : 'Unknown',
                    assignedDate: createdTask.created_at ? new Date(createdTask.created_at).toLocaleDateString() : new Date().toLocaleDateString(),
                    employeeName: `${assignedUser.FirstName || ''} ${assignedUser.LastName || ''}`.trim(),
                    taskSummary: createdTask.description || '',
                    priority: 'Normal'
                };
                await sendTaskAssignmentEmail(
                  assignedUser.email,
                  mailDetails,
                  {
                    fromName: creatorUser ? `${creatorUser.FirstName} ${creatorUser.LastName}` : undefined,
                    fromEmail: creatorUser?.email
                  }
                );
            }
            // Sync to Google services asynchronously
            GoogleService.syncTaskToGoogle(createdTask.id, createdTask, parseInt(assigned_to))
                .then(async (syncResults) => {
                    if (syncResults.success) {
                        // Update task with Google sync status
                        await Task.updateGoogleSyncStatus(
                            createdTask.id,
                            true,
                            syncResults.googleTaskId,
                            syncResults.googleEventId
                        );
                    }
                })
                .catch(error => {
                    if (process.env.NODE_ENV !== 'production') {
                        console.error('Error syncing task to Google:', error);
                    }
                });
        }

        res.status(201).json({ message: 'Task created successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Database error' });
    }
};

const displayData = async (req, res) => {
    try {
        const userId = req.params.userId ? parseInt(req.params.userId, 10) : null;
        const result = await Task.showData(userId);
        res.json(result);
    } catch (err) {
        console.error('Error fetching user tasks:', err);
        res.status(500).json({ error: 'Database error' });
    }
};

const displayTask = async (req, res) => {
    const userId = req.params.userId;

    try {
      const pool = await poolPromise;
      const result = await pool.request()
        .input('userId', sql.VarChar, userId)
        .query(`  SELECT 
      t.*, 
      creator.FirstName AS GivenByFirstName, 
      creator.LastName AS GivenByLastName,
      creator.email AS GivenByEmail,
      assigned.FirstName AS FirstName,
      assigned.LastName AS LastName,
      assigned.email AS email
    FROM 
      tasks t
    LEFT JOIN 
      users creator ON t.created_by = creator.id
    LEFT JOIN 
      users assigned ON t.assigned_to = assigned.id
    WHERE 
      t.created_by = @userId`);
  
      res.json(result.recordset);
    } catch (err) {
      console.error('Error fetching tasks:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
}

const displayMyTask = async (req, res) => {
    const userId = req.params.userId;

    try {
      const pool = await poolPromise;
      const result = await pool.request()
        .input('userId', sql.VarChar, userId)
        .query(`  SELECT 
      t.*, 
      creator.FirstName AS GivenByFirstName, 
      creator.LastName AS GivenByLastName,
      creator.email AS GivenByEmail,
      assigned.FirstName AS FirstName,
      assigned.LastName AS LastName,
      assigned.email AS email
    FROM 
      tasks t
    LEFT JOIN 
      users creator ON t.created_by = creator.id
    LEFT JOIN 
      users assigned ON t.assigned_to = assigned.id
    WHERE 
      t.assigned_to = @userId`);
  
      res.json(result.recordset);
    } catch (err) {
      console.error('Error fetching my tasks:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
}

// New method to manually sync a task to Google
const syncTaskToGoogle = async (req, res) => {
    try {
        const { taskId } = req.params;
        const task = await Task.getTaskById(parseInt(taskId));
        
        if (!task) {
            return res.status(404).json({ message: 'Task not found' });
        }

        if (!task.assigned_to) {
            return res.status(400).json({ message: 'Task is not assigned to anyone' });
        }

        const syncResults = await GoogleService.syncTaskToGoogle(taskId, task, task.assigned_to);
        
        if (syncResults.success) {
            await Task.updateGoogleSyncStatus(
                taskId,
                true,
                syncResults.googleTaskId,
                syncResults.googleEventId
            );
            res.json({ 
                message: 'Task synced to Google successfully',
                googleTaskId: syncResults.googleTaskId,
                googleEventId: syncResults.googleEventId
            });
        } else {
            res.status(400).json({ message: 'Failed to sync task to Google' });
        }
    } catch (err) {
        console.error('Error syncing task to Google:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

const updateTask = async (req, res) => {
    const taskId = parseInt(req.params.taskId);
    const {
        title, description, status, TaskType, target_date,
        assigned_to, department_id, kpi, project
    } = req.body;

    try {
        // Check if task exists and get current data
        const currentTask = await Task.getTaskById(taskId);
        
        if (!currentTask) {
            return res.status(404).json({ error: 'Task not found' });
        }

        // Check if user is authorized to edit this task (creator or assigned user)
        const currentUserId = req.user?.id || req.body.currentUserId;
        if (currentTask.created_by !== currentUserId && currentTask.assigned_to !== currentUserId) {
            return res.status(403).json({ error: 'Not authorized to edit this task' });
        }

        // Update task in database
        await Task.updateTask(taskId, {
            title, description, status, TaskType, target_date,
            assigned_to: parseInt(assigned_to), department_id, kpi, project
        });

        // Get updated task data
        const updatedTask = await Task.getTaskById(taskId);
        


        // Sync to Google if task is assigned to someone with Google integration
        
        if (updatedTask.assigned_to) {
            try {
                let newGoogleTaskId = updatedTask.google_task_id;
                let newGoogleEventId = updatedTask.google_event_id;

                // Delete existing Google task and create new one
                if (updatedTask.google_task_id) {
                    try {
                        await GoogleService.deleteGoogleTask(
                            updatedTask.assigned_to,
                            updatedTask.google_task_id
                        );
                    } catch (deleteError) {
                        // Task might not exist, continue
                    }
                }
                
                // Create new Google task
                newGoogleTaskId = await GoogleService.createGoogleTask(
                    updatedTask.assigned_to,
                    updatedTask
                );

                // Delete existing Google Calendar event and create new one
                if (updatedTask.google_event_id) {
                    try {
                        await GoogleService.deleteGoogleCalendarEvent(
                            updatedTask.assigned_to,
                            updatedTask.google_event_id
                        );
                    } catch (deleteError) {
                        // Event might not exist, continue
                    }
                }
                
                // Create new Google Calendar event
                newGoogleEventId = await GoogleService.createGoogleCalendarEvent(
                    updatedTask.assigned_to,
                    updatedTask
                );

                // Always update the database with new Google IDs since we're creating fresh ones
                await Task.updateGoogleSyncStatus(taskId, true, newGoogleTaskId, newGoogleEventId);
            } catch (error) {
                if (process.env.NODE_ENV !== 'production') {
                    console.error('Error updating Google services:', error);
                }
                // Don't fail the request if Google sync fails
            }
        }

        res.json({ message: 'Task updated successfully', task: updatedTask });
    } catch (err) {
        console.error('Error updating task:', err);
        res.status(500).json({ error: 'Database error: ' + err.message });
    }
};

const deleteTask = async (req, res) => {
    const taskId = parseInt(req.params.taskId);

    try {
        // Check if task exists and get current data
        const currentTask = await Task.getTaskById(taskId);
        if (!currentTask) {
            return res.status(404).json({ error: 'Task not found' });
        }

        // Check if user is authorized to delete this task (creator only)
        const currentUserId = req.user?.id || req.body.currentUserId;
        if (currentTask.created_by !== currentUserId) {
            return res.status(403).json({ error: 'Not authorized to delete this task' });
        }

        // Delete from Google services first
        if (currentTask.synced_to_google && currentTask.assigned_to) {
            try {
                // Delete Google task
                if (currentTask.google_task_id) {
                    await GoogleService.deleteGoogleTask(
                        currentTask.assigned_to,
                        currentTask.google_task_id
                    );
                }

                // Delete Google Calendar event
                if (currentTask.google_event_id) {
                    await GoogleService.deleteGoogleCalendarEvent(
                        currentTask.assigned_to,
                        currentTask.google_event_id
                    );
                }
            } catch (error) {
                console.error('Error deleting from Google services:', error);
                // Continue with database deletion even if Google sync fails
            }
        }

        // Delete task from database
        await Task.deleteTask(taskId);

        res.json({ message: 'Task deleted successfully' });
    } catch (err) {
        console.error('Error deleting task:', err);
        res.status(500).json({ error: 'Database error' });
    }
};

const bulkUploadTasks = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'No file uploaded' });
        }

        // Read the Excel file
        const workbook = XLSX.readFile(req.file.path);
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

        if (jsonData.length < 2) {
            return res.status(400).json({ message: 'File must contain at least a header row and one data row' });
        }

        const headers = jsonData[0];
        const dataRows = jsonData.slice(1);
        const createdTasks = [];
        const errors = [];

        // Get current user ID from cookies
        const token = req.cookies.token;
        if (!token) {
            return res.status(401).json({ message: 'Not authenticated' });
        }

        const jwt = require('jsonwebtoken');
        const JWT_SECRET = "vmart@1212";
        const decoded = jwt.verify(token, JWT_SECRET);
        const created_by = decoded.userId;

        // Process each row
        for (let i = 0; i < dataRows.length; i++) {
            const row = dataRows[i];
            const taskData = {};

            // Map headers to task fields
            headers.forEach((header, colIndex) => {
                const value = row[colIndex] || '';
                const cleanHeader = header ? header.toString().trim().toLowerCase() : '';
                
                switch (cleanHeader) {
                    case 'title':
                    case 'task name':
                    case 'taskname':
                        taskData.title = value;
                        break;
                    case 'description':
                    case 'desc':
                        taskData.description = value;
                        break;
                    case 'assigned_to':
                    case 'assigned to':
                    case 'assignedto':
                    case 'employee':
                    case 'employee name':
                        taskData.assigned_to = value;
                        break;
                    case 'target_date':
                    case 'target date':
                    case 'targetdate':
                    case 'due date':
                    case 'duedate':
                        taskData.target_date = value;
                        break;
                    case 'task_type':
                    case 'task type':
                    case 'tasktype':
                    case 'type':
                        taskData.task_type = value;
                        break;
                    case 'project':
                        taskData.project = value;
                        break;
                    case 'department':
                    case 'department_id':
                    case 'department id':
                        taskData.department = value;
                        break;
                    case 'status':
                        taskData.status = value || 'Pending';
                        break;
                    case 'kpi':
                        taskData.kpi = value;
                        break;
                }
            });

            // Validate required fields
            if (!taskData.title || !taskData.assigned_to || !taskData.target_date) {
                errors.push(`Row ${i + 2}: Missing required fields (Title, Assigned To, or Target Date)`);
                continue;
            }

            try {
                // Find employee by name
                const employee = await User.findByName(taskData.assigned_to);
                if (!employee) {
                    errors.push(`Row ${i + 2}: Employee "${taskData.assigned_to}" not found`);
                    continue;
                }

                // Find department by name if provided
                let department_id = null;
                if (taskData.department) {
                    const department = await require('../models/userModel').Department.findByName(taskData.department);
                    department_id = department ? department.id : null;
                }

                // Create task
                const taskToCreate = {
                    title: taskData.title,
                    description: taskData.description || '',
                    status: taskData.status || 'Pending',
                    target_date: new Date(taskData.target_date),
                    created_by: created_by,
                    assigned_to: employee.id,
                    department_id: department_id,
                    kpi: taskData.kpi || '',
                    TaskType: taskData.task_type || '',
                    project: taskData.project || '',
                    file_attachment: null
                };

                await Task.create(taskToCreate);

                // Get the created task to sync to Google
                const tasks = await Task.showData(created_by);
                const createdTask = tasks.find(task => 
                    task.title === taskData.title && 
                    task.assigned_to === employee.id
                );

                if (createdTask) {
                    // Send assignment email
                    if (employee.email) {
                        const mailDetails = {
                            taskName: createdTask.title,
                            targetDate: createdTask.target_date ? new Date(createdTask.target_date).toLocaleDateString() : '-',
                            assignedBy: `${decoded.FirstName} ${decoded.LastName}`,
                            assignedDate: createdTask.created_at ? new Date(createdTask.created_at).toLocaleDateString() : new Date().toLocaleDateString(),
                            employeeName: `${employee.FirstName || ''} ${employee.LastName || ''}`.trim(),
                            taskSummary: createdTask.description || '',
                            priority: 'Normal'
                        };
                        await sendTaskAssignmentEmail(
                          employee.email,
                          mailDetails,
                          {
                            fromName: `${decoded.FirstName} ${decoded.LastName}`,
                            fromEmail: decoded.email
                          }
                        );
                    }

                    // Sync to Google services asynchronously
                    GoogleService.syncTaskToGoogle(createdTask.id, createdTask, employee.id)
                        .then(async (syncResults) => {
                            if (syncResults.success) {
                                await Task.updateGoogleSyncStatus(
                                    createdTask.id,
                                    true,
                                    syncResults.googleTaskId,
                                    syncResults.googleEventId
                                );
                            }
                        })
                        .catch(error => {
                            if (process.env.NODE_ENV !== 'production') {
                                console.error('Error syncing task to Google:', error);
                            }
                        });
                }

                createdTasks.push({
                    title: taskData.title,
                    employee: employee.FirstName + ' ' + employee.LastName
                });

            } catch (err) {
                errors.push(`Row ${i + 2}: ${err.message}`);
            }
        }

        res.json({
            message: 'Bulk upload completed',
            createdCount: createdTasks.length,
            createdTasks: createdTasks,
            errors: errors
        });

    } catch (err) {
        console.error('Bulk upload error:', err);
        res.status(500).json({ message: 'Server error during bulk upload' });
    }
};

module.exports = { 
    createTask, 
    displayData, 
    displayTask,
    displayMyTask,
    syncTaskToGoogle,
    updateTask,
    deleteTask,
    bulkUploadTasks
};