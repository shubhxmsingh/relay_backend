const { Notification: SNotification } = require("../models");

// Requires auth middleware to set req.user

const create = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: "Not authenticated" });
    const { targetUserId, type, title, message, meta } = req.body || {};
    const toUser = targetUserId || userId;
    const n = await SNotification.create({
      user_id: toUser,
      type,
      title,
      message,
      metadata: meta ? JSON.stringify(meta) : null,
    });
    res.status(201).json(n);
  } catch (e) {
    console.error("Create notification error:", e);
    res
      .status(500)
      .json({ message: "Failed to create notification", error: e?.message });
  }
};

const list = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: "Not authenticated" });
    const unread = String(req.query.unread || "").toLowerCase() === "true";
    const whereClause = { user_id: userId };
    if (unread) {
      whereClause.is_read = false;
    }
    const items = await SNotification.findAll({
      where: whereClause,
      order: [["created_at", "DESC"]],
    });
    res.json(items);
  } catch (e) {
    console.error("List notifications error:", e);
    res
      .status(500)
      .json({ message: "Failed to fetch notifications", error: e?.message });
  }
};

const markRead = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: "Not authenticated" });
    await SNotification.update(
      { is_read: true },
      { where: { id: req.params.id, user_id: userId } }
    );
    res.json({ success: true });
  } catch (e) {
    console.error("Mark read error:", e);
    res.status(500).json({ message: "Failed to mark read", error: e?.message });
  }
};

const markAllRead = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: "Not authenticated" });
    await SNotification.update(
      { is_read: true },
      { where: { user_id: userId } }
    );
    res.json({ success: true });
  } catch (e) {
    console.error("Mark all read error:", e);
    res
      .status(500)
      .json({ message: "Failed to mark all read", error: e?.message });
  }
};

const remove = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: "Not authenticated" });
    await SNotification.destroy({
      where: { id: req.params.id, user_id: userId },
    });
    res.json({ success: true });
  } catch (e) {
    console.error("Remove notification error:", e);
    res
      .status(500)
      .json({ message: "Failed to remove notification", error: e?.message });
  }
};

const clear = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: "Not authenticated" });
    await SNotification.destroy({
      where: { user_id: userId },
    });
    res.json({ success: true });
  } catch (e) {
    console.error("Clear notifications error:", e);
    res
      .status(500)
      .json({ message: "Failed to clear notifications", error: e?.message });
  }
};

module.exports = { create, list, markRead, markAllRead, remove, clear };
