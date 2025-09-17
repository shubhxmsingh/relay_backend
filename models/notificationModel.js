const sql = require('mssql');
const { poolPromise } = require('../db');

// Minimal notifications DAL
// Table expected (create via migration):
// CREATE TABLE notifications (
//   id INT IDENTITY PRIMARY KEY,ye
//   user_id INT NOT NULL,
//   type NVARCHAR(50) NOT NULL,
//   title NVARCHAR(255) NOT NULL,
//   message NVARCHAR(MAX) NULL,
//   meta NVARCHAR(MAX) NULL,
//   read_at DATETIME NULL,
//   created_at DATETIME NOT NULL DEFAULT GETDATE()
// );

const Notifications = {
  async create({ userId, type, title, message, meta }) {
    const pool = await poolPromise;
    const metaStr = meta ? JSON.stringify(meta) : null;
    const taskId = meta && meta.taskId ? parseInt(meta.taskId, 10) : null;
    const taskTitle = meta && meta.taskTitle ? String(meta.taskTitle) : null;
    const result = await pool.request()
      .input('user_id', sql.Int, userId)
      .input('type', sql.NVarChar(50), type || 'info')
      .input('title', sql.NVarChar(255), title || 'Notification')
      .input('message', sql.NVarChar(sql.MAX), message || '')
      .input('priority', sql.NVarChar(20), 'normal')
      .input('task_id', sql.Int, taskId)
      .input('task_title', sql.NVarChar(255), taskTitle)
      .input('metadata', sql.NVarChar(sql.MAX), metaStr)
      .query(`INSERT INTO notifications(user_id, type, title, message, priority, task_id, task_title, metadata, is_read, created_at, updated_at)
              OUTPUT INSERTED.*
              VALUES(@user_id, @type, @title, @message, @priority, @task_id, @task_title, @metadata, 0, GETDATE(), GETDATE())`);
    return result.recordset[0];
  },

  async listByUser(userId, { unreadOnly = false } = {}) {
    const pool = await poolPromise;
    const where = unreadOnly ? 'AND (is_read = 0 OR is_read IS NULL)' : '';
    const result = await pool.request()
      .input('user_id', sql.Int, userId)
      .query(`SELECT id, user_id, type, title, message, priority, task_id, task_title, metadata, is_read, created_at, updated_at
              FROM notifications
              WHERE user_id = @user_id ${where}
              ORDER BY created_at DESC`);
    return result.recordset.map(r => ({
      ...r,
      meta: (() => { try { return r.metadata ? JSON.parse(r.metadata) : null; } catch { return null; } })(),
    }));
  },

  async markRead(id, userId) {
    const pool = await poolPromise;
    await pool.request()
      .input('id', sql.Int, id)
      .input('user_id', sql.Int, userId)
      .query(`UPDATE notifications SET is_read = 1, updated_at = GETDATE() WHERE id = @id AND user_id = @user_id`);
  },

  async markAllRead(userId) {
    const pool = await poolPromise;
    await pool.request()
      .input('user_id', sql.Int, userId)
      .query(`UPDATE notifications SET is_read = 1, updated_at = GETDATE() WHERE user_id = @user_id AND (is_read = 0 OR is_read IS NULL)`);
  },

  async remove(id, userId) {
    const pool = await poolPromise;
    await pool.request()
      .input('id', sql.Int, id)
      .input('user_id', sql.Int, userId)
      .query(`DELETE FROM notifications WHERE id = @id AND user_id = @user_id`);
  },

  async clear(userId) {
    const pool = await poolPromise;
    await pool.request()
      .input('user_id', sql.Int, userId)
      .query(`DELETE FROM notifications WHERE user_id = @user_id`);
  }
};

module.exports = { Notifications };


