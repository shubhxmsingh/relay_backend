const { createGoogleAPIs, refreshAccessToken } = require("../config/google");
const { User: SUser, Task: STask } = require("../sequelize-models");

// Encapsulates Google APIs interactions for Tasks, Calendar, and Gmail
class GoogleService {
  // Create Google task
  static async createGoogleTask(userId, taskData) {
    try {
      // Get user's Google tokens
      const userTokens = await SUser.getGoogleTokens(userId);
      if (!userTokens || !userTokens.google_access_token) {
        throw new Error("User not connected to Google");
      }

      // Check if token is expired and refresh if needed
      let accessToken = userTokens.google_access_token;
      if (
        userTokens.google_token_expires_at &&
        new Date() > new Date(userTokens.google_token_expires_at)
      ) {
        const refreshedTokens = await refreshAccessToken(
          userTokens.google_refresh_token
        );
        accessToken = refreshedTokens.access_token;

        // Update tokens in database
        const newExpiresAt = refreshedTokens.expires_in
          ? new Date(Date.now() + refreshedTokens.expires_in * 1000)
          : new Date(Date.now() + 3600 * 1000); // Default 1 hour

        await SUser.updateGoogleTokens(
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
      const defaultTaskList =
        taskList.data.items.find((list) => list.title === "@default") ||
        taskList.data.items[0];

      const googleTask = await apis.tasks.tasks.insert({
        tasklist: defaultTaskList.id,
        requestBody: {
          title: taskData.title,
          notes: taskData.description || "",
          due: taskData.target_date
            ? new Date(taskData.target_date).toISOString()
            : null,
          status: "needsAction",
        },
      });

      return googleTask.data.id;
    } catch (error) {
      // Don't log as error if it's just an authentication issue
      if (
        error.message &&
        error.message.includes("Google authentication expired")
      ) {
        console.warn(
          "Google Task creation skipped - authentication expired:",
          error.message
        );
      } else {
        console.error("Error creating Google task:", error.message);
      }
      throw error;
    }
  }

  // Create Google Calendar event
  static async createGoogleCalendarEvent(userId, taskData) {
    try {
      // Get user's Google tokens
      const userTokens = await SUser.getGoogleTokens(userId);
      if (!userTokens || !userTokens.google_access_token) {
        throw new Error("User not connected to Google");
      }

      // Check if token is expired and refresh if needed
      let accessToken = userTokens.google_access_token;
      if (
        userTokens.google_token_expires_at &&
        new Date() > new Date(userTokens.google_token_expires_at)
      ) {
        const refreshedTokens = await refreshAccessToken(
          userTokens.google_refresh_token
        );
        accessToken = refreshedTokens.access_token;

        // Update tokens in database
        const newExpiresAt = refreshedTokens.expires_in
          ? new Date(Date.now() + refreshedTokens.expires_in * 1000)
          : new Date(Date.now() + 3600 * 1000); // Default 1 hour

        await SUser.updateGoogleTokens(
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
        description: taskData.description || "",
        start: {
          dateTime: taskData.target_date
            ? new Date(taskData.target_date).toISOString()
            : new Date().toISOString(),
          timeZone: "UTC",
        },
        end: {
          dateTime: taskData.target_date
            ? new Date(
                new Date(taskData.target_date).getTime() + 60 * 60 * 1000
              ).toISOString()
            : new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          timeZone: "UTC",
        },
        reminders: {
          useDefault: false,
          overrides: [
            { method: "email", minutes: 24 * 60 }, // 1 day before
            { method: "popup", minutes: 30 }, // 30 minutes before
          ],
        },
      };

      const calendarEvent = await apis.calendar.events.insert({
        calendarId: "primary",
        requestBody: event,
      });

      return calendarEvent.data.id;
    } catch (error) {
      // Don't log as error if it's just an authentication issue
      if (
        error.message &&
        error.message.includes("Google authentication expired")
      ) {
        console.warn(
          "Google Calendar sync skipped - authentication expired:",
          error.message
        );
      } else {
        console.error("Error creating Google Calendar event:", error.message);
      }
      throw error;
    }
  }

  // Send Gmail notification
  static async sendGmailNotification(userId, taskData, recipientEmail) {
    try {
      // Get user's Google tokens
      const userTokens = await SUser.getGoogleTokens(userId);
      if (!userTokens || !userTokens.google_access_token) {
        throw new Error("User not connected to Google");
      }

      // Check if token is expired and refresh if needed
      let accessToken = userTokens.google_access_token;
      if (
        userTokens.google_token_expires_at &&
        new Date() > new Date(userTokens.google_token_expires_at)
      ) {
        const refreshedTokens = await refreshAccessToken(
          userTokens.google_refresh_token
        );
        accessToken = refreshedTokens.access_token;

        // Update tokens in database
        const newExpiresAt = refreshedTokens.expires_in
          ? new Date(Date.now() + refreshedTokens.expires_in * 1000)
          : new Date(Date.now() + 3600 * 1000); // Default 1 hour

        await SUser.updateGoogleTokens(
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
                    <p><strong>Description:</strong> ${
                      taskData.description || "No description provided"
                    }</p>
                    <p><strong>Type:</strong> ${
                      taskData.priority || taskData.TaskType || "Not specified"
                    }</p>
                    <p><strong>Project:</strong> ${
                      taskData.project || "Not specified"
                    }</p>
                    <p><strong>Target Date:</strong> ${
                      taskData.target_date
                        ? new Date(taskData.target_date).toLocaleDateString()
                        : "Not specified"
                    }</p>
                    <p><strong>Status:</strong> ${
                      taskData.status || "Pending"
                    }</p>
                    <br>
                            <p>Please log in to your Karma platform to view and manage this task.</p>
        <p>Best regards,<br>Karma Team</p>
                </div>
            `;

      const message = {
        raw: Buffer.from(
          `To: ${recipientEmail}\r\n` +
            `Subject: New Task Assigned: ${taskData.title}\r\n` +
            `Content-Type: text/html; charset=utf-8\r\n` +
            `\r\n` +
            emailContent
        )
          .toString("base64")
          .replace(/\+/g, "-")
          .replace(/\//g, "_")
          .replace(/=+$/, ""),
      };

      const sentMessage = await apis.gmail.users.messages.send({
        userId: "me",
        requestBody: message,
      });

      return sentMessage.data.id;
    } catch (error) {
      console.error("Error sending Gmail notification:", error);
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
        success: false,
      };

      // Check if user has Google integration
      const hasValidToken = await SUser.hasValidGoogleToken(assignedUserId);

      if (!hasValidToken) {
        // Let's also check if user has any Google tokens at all
        const userTokens = await SUser.getGoogleTokens(assignedUserId);

        if (!userTokens?.google_access_token) {
          return results;
        }
      }

      // Create Google task
      try {
        results.googleTaskId = await this.createGoogleTask(
          assignedUserId,
          taskData
        );
      } catch (error) {
        // Don't log as error if it's just an authentication issue
        if (
          error.message &&
          error.message.includes("Google authentication expired")
        ) {
          console.warn("Google Task creation skipped - authentication expired");
        } else {
          console.error("Failed to create Google task:", error.message);
        }
      }

      // Create Google Calendar event
      try {
        results.googleEventId = await this.createGoogleCalendarEvent(
          assignedUserId,
          taskData
        );
      } catch (error) {
        // Don't log as error if it's just an authentication issue
        if (
          error.message &&
          error.message.includes("Google authentication expired")
        ) {
          console.warn(
            "Google Calendar event creation skipped - authentication expired"
          );
        } else {
          console.error(
            "Failed to create Google Calendar event:",
            error.message
          );
        }
      }

      // Send Gmail notification (optional - you might want to get the assigned user's email)
      try {
        // You would need to get the assigned user's email here
        // For now, we'll skip this or you can implement it based on your needs
        // results.gmailMessageId = await this.sendGmailNotification(assignedUserId, taskData, assignedUserEmail);
      } catch (error) {
        console.error("Failed to send Gmail notification:", error);
      }

      results.success = true;
      return results;
    } catch (error) {
      // Don't log as error if it's just an authentication issue
      if (
        error.message &&
        error.message.includes("Google authentication expired")
      ) {
        console.warn(
          "Google sync skipped - authentication expired:",
          error.message
        );
      } else {
        console.error("Error syncing task to Google:", error.message);
      }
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
      const userTokens = await SUser.getGoogleTokens(userId);
      if (!userTokens || !userTokens.google_access_token) {
        throw new Error("User not connected to Google");
      }

      // Check if token is expired and refresh if needed
      let accessToken = userTokens.google_access_token;
      if (
        userTokens.google_token_expires_at &&
        new Date() > new Date(userTokens.google_token_expires_at)
      ) {
        const refreshedTokens = await refreshAccessToken(
          userTokens.google_refresh_token
        );
        accessToken = refreshedTokens.access_token;

        // Update tokens in database
        const newExpiresAt = refreshedTokens.expires_in
          ? new Date(Date.now() + refreshedTokens.expires_in * 1000)
          : new Date(Date.now() + 3600 * 1000); // Default 1 hour

        await SUser.updateGoogleTokens(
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
      const defaultTaskList =
        taskList.data.items.find((list) => list.title === "@default") ||
        taskList.data.items[0];

      await apis.tasks.tasks.delete({
        tasklist: defaultTaskList.id,
        task: googleTaskId,
      });

      return { success: true };
    } catch (error) {
      // Don't log 404/410 errors as they're expected when task doesn't exist or is already deleted
      if (error.status !== 404 && error.status !== 410) {
        console.error("Error deleting Google task:", error.message);
        throw error;
      }
      // For 404/410 errors, return success since the task is already deleted
      return { success: true };
    }
  }

  // Delete Google Calendar event
  static async deleteGoogleCalendarEvent(userId, googleEventId) {
    try {
      if (!googleEventId) {
        return { success: true }; // No Google event to delete
      }

      // Get user's Google tokens
      const userTokens = await SUser.getGoogleTokens(userId);
      if (!userTokens || !userTokens.google_access_token) {
        throw new Error("User not connected to Google");
      }

      // Check if token is expired and refresh if needed
      let accessToken = userTokens.google_access_token;
      if (
        userTokens.google_token_expires_at &&
        new Date() > new Date(userTokens.google_token_expires_at)
      ) {
        const refreshedTokens = await refreshAccessToken(
          userTokens.google_refresh_token
        );
        accessToken = refreshedTokens.access_token;

        // Update tokens in database
        const newExpiresAt = refreshedTokens.expires_in
          ? new Date(Date.now() + refreshedTokens.expires_in * 1000)
          : new Date(Date.now() + 3600 * 1000); // Default 1 hour

        await SUser.updateGoogleTokens(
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
        calendarId: "primary",
        eventId: googleEventId,
      });

      return { success: true };
    } catch (error) {
      // Don't log 404/410 errors as they're expected when event doesn't exist or is already deleted
      if (error.status !== 404 && error.status !== 410) {
        console.error("Error deleting Google Calendar event:", error.message);
        throw error;
      }
      // For 404/410 errors, return success since the event is already deleted
      return { success: true };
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
      const userTokens = await SUser.getGoogleTokens(userId);
      if (!userTokens || !userTokens.google_access_token) {
        throw new Error("User not connected to Google");
      }

      // Check if token is expired and refresh if needed
      let accessToken = userTokens.google_access_token;
      if (
        userTokens.google_token_expires_at &&
        new Date() > new Date(userTokens.google_token_expires_at)
      ) {
        const refreshedTokens = await refreshAccessToken(
          userTokens.google_refresh_token
        );
        accessToken = refreshedTokens.access_token;

        // Update tokens in database
        const newExpiresAt = refreshedTokens.expires_in
          ? new Date(Date.now() + refreshedTokens.expires_in * 1000)
          : new Date(Date.now() + 3600 * 1000); // Default 1 hour

        await SUser.updateGoogleTokens(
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
      const defaultTaskList =
        taskList.data.items.find((list) => list.title === "@default") ||
        taskList.data.items[0];

      try {
        // Try to update the task directly - if it fails, we'll know the task doesn't exist
        const updatedTask = await apis.tasks.tasks.update({
          tasklist: defaultTaskList.id,
          task: googleTaskId,
          requestBody: {
            title: taskData.title,
            notes: taskData.description || "",
            due: taskData.target_date
              ? new Date(taskData.target_date).toISOString()
              : null,
            status:
              taskData.status === "Completed" ? "completed" : "needsAction",
          },
        });

        return updatedTask.data.id;
      } catch (updateError) {
        // Clear the invalid Google task ID from database
        try {
          await STask.update(
            { google_task_id: null },
            { where: { google_task_id: taskId } }
          );
        } catch (clearError) {
          console.error("Error clearing invalid Google task ID:", clearError);
        }

        // Don't create new task, just return null to indicate no Google sync
        return null;
      }
    } catch (error) {
      console.error("Error updating Google task:", error);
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
      const userTokens = await SUser.getGoogleTokens(userId);
      if (!userTokens || !userTokens.google_access_token) {
        throw new Error("User not connected to Google");
      }

      // Check if token is expired and refresh if needed
      let accessToken = userTokens.google_access_token;
      if (
        userTokens.google_token_expires_at &&
        new Date() > new Date(userTokens.google_token_expires_at)
      ) {
        const refreshedTokens = await refreshAccessToken(
          userTokens.google_refresh_token
        );
        accessToken = refreshedTokens.access_token;

        // Update tokens in database
        const newExpiresAt = refreshedTokens.expires_in
          ? new Date(Date.now() + refreshedTokens.expires_in * 1000)
          : new Date(Date.now() + 3600 * 1000); // Default 1 hour

        await SUser.updateGoogleTokens(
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
        description: taskData.description || "",
        start: {
          dateTime: taskData.target_date
            ? new Date(taskData.target_date).toISOString()
            : new Date().toISOString(),
          timeZone: "UTC",
        },
        end: {
          dateTime: taskData.target_date
            ? new Date(
                new Date(taskData.target_date).getTime() + 60 * 60 * 1000
              ).toISOString()
            : new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          timeZone: "UTC",
        },
        reminders: {
          useDefault: false,
          overrides: [
            { method: "email", minutes: 24 * 60 },
            { method: "popup", minutes: 30 },
          ],
        },
      };

      const updatedEvent = await apis.calendar.events.update({
        calendarId: "primary",
        eventId: googleEventId,
        requestBody: event,
      });

      return updatedEvent.data.id;
    } catch (error) {
      console.error("Error updating Google Calendar event:", error);
      throw error;
    }
  }

  // Sync all existing tasks for a user to Google services
  static async syncAllUserTasks(userId) {
    try {
      // Using Sequelize models already imported at top

      // Get user's Google tokens
      const user = await SUser.findByPk(userId, {
        attributes: [
          "google_access_token",
          "google_refresh_token",
          "google_token_expires_at",
        ],
      });
      const userTokens = user
        ? {
            google_access_token: user.google_access_token,
            google_refresh_token: user.google_refresh_token,
            google_token_expires_at: user.google_token_expires_at,
          }
        : null;

      if (!userTokens || !userTokens.google_access_token) {
        console.log(`User ${userId} not connected to Google - skipping sync`);
        return { success: false, message: "User not connected to Google" };
      }

      // Get all tasks for this user that haven't been synced yet
      const unsyncedTasks = await STask.findAll({
        where: {
          assigned_to: userId,
          synced_to_google: false,
        },
      });

      if (unsyncedTasks.length === 0) {
        console.log(`No unsynced tasks found for user ${userId}`);
        return {
          success: true,
          message: "All tasks already synced",
          syncedCount: 0,
        };
      }

      console.log(
        `Found ${unsyncedTasks.length} unsynced tasks for user ${userId}`
      );

      let syncedCount = 0;
      let failedCount = 0;
      const errors = [];

      // Sync each task
      for (const task of unsyncedTasks) {
        try {
          const syncResults = await this.syncTaskToGoogle(
            task.id,
            task,
            userId
          );

          if (syncResults.success) {
            // Update the task with Google sync status
            await STask.update(
              {
                synced_to_google: true,
                google_task_id: syncResults.googleTaskId,
              },
              { where: { id: task.id } }
            );
            syncedCount++;
            console.log(`Successfully synced task ${task.id} to Google`);
          } else {
            failedCount++;
            errors.push(`Task ${task.id}: Sync failed`);
          }
        } catch (error) {
          failedCount++;
          const errorMsg = `Task ${task.id}: ${error.message}`;
          errors.push(errorMsg);
          console.warn(`Failed to sync task ${task.id}:`, error.message);
        }
      }

      return {
        success: syncedCount > 0,
        message: `Synced ${syncedCount} tasks, ${failedCount} failed`,
        syncedCount,
        failedCount,
        errors,
      };
    } catch (error) {
      console.error("Error syncing all user tasks:", error);
      return { success: false, message: error.message };
    }
  }
}

module.exports = GoogleService;
