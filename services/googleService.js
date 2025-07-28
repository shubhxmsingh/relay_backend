const { createGoogleAPIs, refreshAccessToken } = require('../config/google');
const { User } = require('../models/userModel');
const { Task } = require('../models/taskModels');

class GoogleService {
    // Create Google task
    static async createGoogleTask(userId, taskData) {
        try {
            // Get user's Google tokens
            const userTokens = await User.getGoogleTokens(userId);
            if (!userTokens || !userTokens.google_access_token) {
                throw new Error('User not connected to Google');
            }

            // Check if token is expired and refresh if needed
            let accessToken = userTokens.google_access_token;
            if (userTokens.google_token_expires_at && new Date() > new Date(userTokens.google_token_expires_at)) {
                const refreshedTokens = await refreshAccessToken(userTokens.google_refresh_token);
                accessToken = refreshedTokens.access_token;
                
                // Update tokens in database
                const newExpiresAt = refreshedTokens.expires_in 
                    ? new Date(Date.now() + (refreshedTokens.expires_in * 1000))
                    : new Date(Date.now() + (3600 * 1000)); // Default 1 hour
                
                await User.updateGoogleTokens(
                    userId,
                    refreshedTokens.access_token,
                    userTokens.google_refresh_token,
                    newExpiresAt
                );
            }

            // Create Google APIs instance
            const apis = createGoogleAPIs(accessToken);

            // Create task in Google Tasks
            const taskList = await apis.tasks.tasklists.list();
            const defaultTaskList = taskList.data.items.find(list => list.title === '@default') || taskList.data.items[0];

            const googleTask = await apis.tasks.tasks.insert({
                tasklist: defaultTaskList.id,
                requestBody: {
                    title: taskData.title,
                    notes: taskData.description || '',
                    due: taskData.target_date ? new Date(taskData.target_date).toISOString() : null,
                    status: 'needsAction'
                }
            });

            return googleTask.data.id;
        } catch (error) {
            console.error('Error creating Google task:', error);
            throw error;
        }
    }

    // Create Google Calendar event
    static async createGoogleCalendarEvent(userId, taskData) {
        try {
            // Get user's Google tokens
            const userTokens = await User.getGoogleTokens(userId);
            if (!userTokens || !userTokens.google_access_token) {
                throw new Error('User not connected to Google');
            }

            // Check if token is expired and refresh if needed
            let accessToken = userTokens.google_access_token;
            if (userTokens.google_token_expires_at && new Date() > new Date(userTokens.google_token_expires_at)) {
                const refreshedTokens = await refreshAccessToken(userTokens.google_refresh_token);
                accessToken = refreshedTokens.access_token;
                
                // Update tokens in database
                const newExpiresAt = refreshedTokens.expires_in 
                    ? new Date(Date.now() + (refreshedTokens.expires_in * 1000))
                    : new Date(Date.now() + (3600 * 1000)); // Default 1 hour
                
                await User.updateGoogleTokens(
                    userId,
                    refreshedTokens.access_token,
                    userTokens.google_refresh_token,
                    newExpiresAt
                );
            }

            // Create Google APIs instance
            const apis = createGoogleAPIs(accessToken);

            // Create calendar event
            const event = {
                summary: `Task: ${taskData.title}`,
                description: taskData.description || '',
                start: {
                    dateTime: taskData.target_date ? new Date(taskData.target_date).toISOString() : new Date().toISOString(),
                    timeZone: 'UTC',
                },
                end: {
                    dateTime: taskData.target_date ? new Date(new Date(taskData.target_date).getTime() + 60 * 60 * 1000).toISOString() : new Date(Date.now() + 60 * 60 * 1000).toISOString(),
                    timeZone: 'UTC',
                },
                reminders: {
                    useDefault: false,
                    overrides: [
                        { method: 'email', minutes: 24 * 60 }, // 1 day before
                        { method: 'popup', minutes: 30 }, // 30 minutes before
                    ],
                },
            };

            const calendarEvent = await apis.calendar.events.insert({
                calendarId: 'primary',
                requestBody: event,
            });

            return calendarEvent.data.id;
        } catch (error) {
            console.error('Error creating Google Calendar event:', error);
            throw error;
        }
    }

    // Send Gmail notification
    static async sendGmailNotification(userId, taskData, recipientEmail) {
        try {
            // Get user's Google tokens
            const userTokens = await User.getGoogleTokens(userId);
            if (!userTokens || !userTokens.google_access_token) {
                throw new Error('User not connected to Google');
            }

            // Check if token is expired and refresh if needed
            let accessToken = userTokens.google_access_token;
            if (userTokens.google_token_expires_at && new Date() > new Date(userTokens.google_token_expires_at)) {
                const refreshedTokens = await refreshAccessToken(userTokens.google_refresh_token);
                accessToken = refreshedTokens.access_token;
                
                // Update tokens in database
                const newExpiresAt = refreshedTokens.expires_in 
                    ? new Date(Date.now() + (refreshedTokens.expires_in * 1000))
                    : new Date(Date.now() + (3600 * 1000)); // Default 1 hour
                
                await User.updateGoogleTokens(
                    userId,
                    refreshedTokens.access_token,
                    userTokens.google_refresh_token,
                    newExpiresAt
                );
            }

            // Create Google APIs instance
            const apis = createGoogleAPIs(accessToken);

            // Create email message
            const emailContent = `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                    <h2 style="color: #333;">New Task Assigned</h2>
                    <p><strong>Task:</strong> ${taskData.title}</p>
                    <p><strong>Description:</strong> ${taskData.description || 'No description provided'}</p>
                    <p><strong>Type:</strong> ${taskData.TaskType || 'Not specified'}</p>
                    <p><strong>Project:</strong> ${taskData.project || 'Not specified'}</p>
                    <p><strong>Target Date:</strong> ${taskData.target_date ? new Date(taskData.target_date).toLocaleDateString() : 'Not specified'}</p>
                    <p><strong>Status:</strong> ${taskData.status || 'Pending'}</p>
                    <br>
                    <p>Please log in to your taskboard to view and manage this task.</p>
                    <p>Best regards,<br>Vmart Taskboard Team</p>
                </div>
            `;

            const message = {
                raw: Buffer.from(
                    `To: ${recipientEmail}\r\n` +
                    `Subject: New Task Assigned: ${taskData.title}\r\n` +
                    `Content-Type: text/html; charset=utf-8\r\n` +
                    `\r\n` +
                    emailContent
                ).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
            };

            const sentMessage = await apis.gmail.users.messages.send({
                userId: 'me',
                requestBody: message,
            });

            return sentMessage.data.id;
        } catch (error) {
            console.error('Error sending Gmail notification:', error);
            throw error;
        }
    }

    // Sync task to Google services
    static async syncTaskToGoogle(taskId, taskData, assignedUserId) {
        try {
            const results = {
                googleTaskId: null,
                googleEventId: null,
                gmailMessageId: null,
                success: false
            };

            // Check if user has Google integration
            const hasValidToken = await User.hasValidGoogleToken(assignedUserId);
            
            if (!hasValidToken) {
                // Let's also check if user has any Google tokens at all
                const userTokens = await User.getGoogleTokens(assignedUserId);
                
                if (!userTokens?.google_access_token) {
                    return results;
                }
            }

            // Create Google task
            try {
                results.googleTaskId = await this.createGoogleTask(assignedUserId, taskData);
            } catch (error) {
                console.error('Failed to create Google task:', error);
            }

            // Create Google Calendar event
            try {
                results.googleEventId = await this.createGoogleCalendarEvent(assignedUserId, taskData);
            } catch (error) {
                console.error('Failed to create Google Calendar event:', error);
            }

            // Send Gmail notification (optional - you might want to get the assigned user's email)
            try {
                // You would need to get the assigned user's email here
                // For now, we'll skip this or you can implement it based on your needs
                // results.gmailMessageId = await this.sendGmailNotification(assignedUserId, taskData, assignedUserEmail);
            } catch (error) {
                console.error('Failed to send Gmail notification:', error);
            }

            results.success = true;
            return results;
        } catch (error) {
            console.error('Error syncing task to Google:', error);
            throw error;
        }
    }

    // Delete Google task
    static async deleteGoogleTask(userId, googleTaskId) {
        try {
            if (!googleTaskId) {
                return { success: true }; // No Google task to delete
            }

            // Get user's Google tokens
            const userTokens = await User.getGoogleTokens(userId);
            if (!userTokens || !userTokens.google_access_token) {
                throw new Error('User not connected to Google');
            }

            // Check if token is expired and refresh if needed
            let accessToken = userTokens.google_access_token;
            if (userTokens.google_token_expires_at && new Date() > new Date(userTokens.google_token_expires_at)) {
                const refreshedTokens = await refreshAccessToken(userTokens.google_refresh_token);
                accessToken = refreshedTokens.access_token;
                
                // Update tokens in database
                const newExpiresAt = refreshedTokens.expires_in 
                    ? new Date(Date.now() + (refreshedTokens.expires_in * 1000))
                    : new Date(Date.now() + (3600 * 1000)); // Default 1 hour
                
                await User.updateGoogleTokens(
                    userId,
                    refreshedTokens.access_token,
                    userTokens.google_refresh_token,
                    newExpiresAt
                );
            }

            // Create Google APIs instance
            const apis = createGoogleAPIs(accessToken);

            // Delete task from Google Tasks
            const taskList = await apis.tasks.tasklists.list();
            const defaultTaskList = taskList.data.items.find(list => list.title === '@default') || taskList.data.items[0];

            await apis.tasks.tasks.delete({
                tasklist: defaultTaskList.id,
                task: googleTaskId
            });

            return { success: true };
        } catch (error) {
            console.error('Error deleting Google task:', error);
            // Only log in development
            // if (process.env.NODE_ENV !== 'production') {
            //     console.error('Error deleting Google task:', error);
            // }
            throw error;
        }
    }

    // Delete Google Calendar event
    static async deleteGoogleCalendarEvent(userId, googleEventId) {
        try {
            if (!googleEventId) {
                return { success: true }; // No Google event to delete
            }

            // Get user's Google tokens
            const userTokens = await User.getGoogleTokens(userId);
            if (!userTokens || !userTokens.google_access_token) {
                throw new Error('User not connected to Google');
            }

            // Check if token is expired and refresh if needed
            let accessToken = userTokens.google_access_token;
            if (userTokens.google_token_expires_at && new Date() > new Date(userTokens.google_token_expires_at)) {
                const refreshedTokens = await refreshAccessToken(userTokens.google_refresh_token);
                accessToken = refreshedTokens.access_token;
                
                // Update tokens in database
                const newExpiresAt = refreshedTokens.expires_in 
                    ? new Date(Date.now() + (refreshedTokens.expires_in * 1000))
                    : new Date(Date.now() + (3600 * 1000)); // Default 1 hour
                
                await User.updateGoogleTokens(
                    userId,
                    refreshedTokens.access_token,
                    userTokens.google_refresh_token,
                    newExpiresAt
                );
            }

            // Create Google APIs instance
            const apis = createGoogleAPIs(accessToken);

            // Delete event from Google Calendar
            await apis.calendar.events.delete({
                calendarId: 'primary',
                eventId: googleEventId
            });

            return { success: true };
        } catch (error) {
            console.error('Error deleting Google Calendar event:', error);
            throw error;
        }
    }

    // Update Google task
    static async updateGoogleTask(userId, googleTaskId, taskData, taskId = null) {
        try {
            if (!googleTaskId) {
                // If no Google task exists, create a new one
                return await this.createGoogleTask(userId, taskData);
            }

            // Get user's Google tokens
            const userTokens = await User.getGoogleTokens(userId);
            if (!userTokens || !userTokens.google_access_token) {
                throw new Error('User not connected to Google');
            }

            // Check if token is expired and refresh if needed
            let accessToken = userTokens.google_access_token;
            if (userTokens.google_token_expires_at && new Date() > new Date(userTokens.google_token_expires_at)) {
                const refreshedTokens = await refreshAccessToken(userTokens.google_refresh_token);
                accessToken = refreshedTokens.access_token;
                
                // Update tokens in database
                const newExpiresAt = refreshedTokens.expires_in 
                    ? new Date(Date.now() + (refreshedTokens.expires_in * 1000))
                    : new Date(Date.now() + (3600 * 1000)); // Default 1 hour
                
                await User.updateGoogleTokens(
                    userId,
                    refreshedTokens.access_token,
                    userTokens.google_refresh_token,
                    newExpiresAt
                );
            }

            // Create Google APIs instance
            const apis = createGoogleAPIs(accessToken);

            // Update task in Google Tasks
            const taskList = await apis.tasks.tasklists.list();
            const defaultTaskList = taskList.data.items.find(list => list.title === '@default') || taskList.data.items[0];

            try {
                // Try to update the task directly - if it fails, we'll know the task doesn't exist
                const updatedTask = await apis.tasks.tasks.update({
                    tasklist: defaultTaskList.id,
                    task: googleTaskId,
                    requestBody: {
                        title: taskData.title,
                        notes: taskData.description || '',
                        due: taskData.target_date ? new Date(taskData.target_date).toISOString() : null,
                        status: taskData.status === 'Completed' ? 'completed' : 'needsAction'
                    }
                });

                return updatedTask.data.id;
            } catch (updateError) {
                // Clear the invalid Google task ID from database
                try {
                    await Task.clearInvalidGoogleTaskId(taskId);
                } catch (clearError) {
                    console.error('Error clearing invalid Google task ID:', clearError);
                }
                
                // Don't create new task, just return null to indicate no Google sync
                return null;
            }
        } catch (error) {
            console.error('Error updating Google task:', error);
            throw error;
        }
    }

    // Update Google Calendar event
    static async updateGoogleCalendarEvent(userId, googleEventId, taskData) {
        try {
            if (!googleEventId) {
                // If no Google event exists, create a new one
                return await this.createGoogleCalendarEvent(userId, taskData);
            }

            // Get user's Google tokens
            const userTokens = await User.getGoogleTokens(userId);
            if (!userTokens || !userTokens.google_access_token) {
                throw new Error('User not connected to Google');
            }

            // Check if token is expired and refresh if needed
            let accessToken = userTokens.google_access_token;
            if (userTokens.google_token_expires_at && new Date() > new Date(userTokens.google_token_expires_at)) {
                const refreshedTokens = await refreshAccessToken(userTokens.google_refresh_token);
                accessToken = refreshedTokens.access_token;
                
                // Update tokens in database
                const newExpiresAt = refreshedTokens.expires_in 
                    ? new Date(Date.now() + (refreshedTokens.expires_in * 1000))
                    : new Date(Date.now() + (3600 * 1000)); // Default 1 hour
                
                await User.updateGoogleTokens(
                    userId,
                    refreshedTokens.access_token,
                    userTokens.google_refresh_token,
                    newExpiresAt
                );
            }

            // Create Google APIs instance
            const apis = createGoogleAPIs(accessToken);

            // Update calendar event
            const event = {
                summary: `Task: ${taskData.title}`,
                description: taskData.description || '',
                start: {
                    dateTime: taskData.target_date ? new Date(taskData.target_date).toISOString() : new Date().toISOString(),
                    timeZone: 'UTC',
                },
                end: {
                    dateTime: taskData.target_date ? new Date(new Date(taskData.target_date).getTime() + 60 * 60 * 1000).toISOString() : new Date(Date.now() + 60 * 60 * 1000).toISOString(),
                    timeZone: 'UTC',
                },
                reminders: {
                    useDefault: false,
                    overrides: [
                        { method: 'email', minutes: 24 * 60 },
                        { method: 'popup', minutes: 30 },
                    ],
                },
            };

            const updatedEvent = await apis.calendar.events.update({
                calendarId: 'primary',
                eventId: googleEventId,
                requestBody: event
            });

            return updatedEvent.data.id;
        } catch (error) {
            console.error('Error updating Google Calendar event:', error);
            throw error;
        }
    }
}

module.exports = GoogleService; 