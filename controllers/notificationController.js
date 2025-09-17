const { Notifications } = require('../models/notificationModel');

// Requires auth middleware to set req.user

const create = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Not authenticated' });
    const { targetUserId, type, title, message, meta } = req.body || {};
    const toUser = targetUserId || userId;
    const n = await Notifications.create({ userId: toUser, type, title, message, meta });
    res.status(201).json(n);
  } catch (e) {
    console.error('Create notification error:', e);
    res.status(500).json({ message: 'Failed to create notification', error: e?.message });
  }
};

const list = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Not authenticated' });
    const unread = String(req.query.unread || '').toLowerCase() === 'true';
    const items = await Notifications.listByUser(userId, { unreadOnly: unread });
    res.json(items);
  } catch (e) {
    console.error('List notifications error:', e);
    res.status(500).json({ message: 'Failed to fetch notifications', error: e?.message });
  }
};

const markRead = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Not authenticated' });
    await Notifications.markRead(parseInt(req.params.id, 10), userId);
    res.json({ success: true });
  } catch (e) {
    console.error('Mark read error:', e);
    res.status(500).json({ message: 'Failed to mark read', error: e?.message });
  }
};

const markAllRead = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Not authenticated' });
    await Notifications.markAllRead(userId);
    res.json({ success: true });
  } catch (e) {
    console.error('Mark all read error:', e);
    res.status(500).json({ message: 'Failed to mark all read', error: e?.message });
  }
};

const remove = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Not authenticated' });
    await Notifications.remove(parseInt(req.params.id, 10), userId);
    res.json({ success: true });
  } catch (e) {
    console.error('Remove notification error:', e);
    res.status(500).json({ message: 'Failed to remove notification', error: e?.message });
  }
};

const clear = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Not authenticated' });
    await Notifications.clear(userId);
    res.json({ success: true });
  } catch (e) {
    console.error('Clear notifications error:', e);
    res.status(500).json({ message: 'Failed to clear notifications', error: e?.message });
  }
};

module.exports = { create, list, markRead, markAllRead, remove, clear };


