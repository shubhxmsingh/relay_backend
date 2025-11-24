const { Group, User, Notification } = require("../models");

const listGroups = async (req, res) => {
  try {
    const me = req.user;
    if (!me) return res.status(401).json({ message: "Not authenticated" });
    const myId = me.userId || me.id || me.sub;

    const groups = await Group.findAll({
      include: [
        {
          model: User,
          as: "members",
          attributes: ["id", "first_name", "last_name", "email"],
        },
      ],   
      order: [["id", "DESC"]],
    });

    const mappedAll = groups.map((g) => {
      const members = Array.isArray(g.members) ? g.members : [];
      return {
        id: g.id,
        groupName: g.name,
        description: g.description,
        members: members.map((m) => m.id),
        memberLabels: members.map(
          (m) =>
            `${m.first_name || ""} ${m.last_name || ""}`.trim() +
            (m.email ? ` (${m.email})` : "")
        ),
        created_at: g.created_at,
        updated_at: g.updated_at,
        created_by: g.created_by,
      };
    });

    const filtered = mappedAll.filter(
      (g) =>
        String(g.created_by || "") === String(myId || "") ||
        g.members.some((id) => String(id) === String(myId))
    );
    res.json(filtered);
  } catch (e) {
    res.status(500).json({ message: "Failed to load groups" });
  }
};

const createGroup = async (req, res) => {
  try {
    const { groupName, description, members } = req.body;
    if (!groupName || !Array.isArray(members) || members.length === 0) {
      return res.status(400).json({ message: "Invalid payload" });
    }
    const created_by = req.user?.userId || null;
    if (!created_by)
      return res.status(401).json({ message: "Not authenticated" });

    const group = await Group.create({
      name: groupName,
      description: description || null,
      created_by,
    });

    const memberIds = members.map(String);
    if (memberIds.length) {
      await group.setMembers(memberIds);
    }

    // Notify creator
    try {
      await Notification.create({
        user_id: created_by,
        type: "group_created",
        title: "New group created",
        message: `Group "${group.name}" has been created.`,
        metadata: JSON.stringify({ groupId: group.id, groupName: group.name }),
      });
    } catch (e) {
      console.warn("Notification (group_created) failed:", e.message);
    }
    res.status(201).json({ id: group.id });
  } catch (e) {
    res.status(500).json({ message: "Failed to create group" });
  }
};

const updateGroup = async (req, res) => {
  try {
    const id = req.params.id;
    const { groupName, description, members } = req.body;
    const group = await Group.findByPk(id);
    if (!group) return res.status(404).json({ message: "Group not found" });

    await group.update({
      name: groupName !== undefined ? groupName : group.name,
      description: description !== undefined ? description : group.description,
    });

    if (Array.isArray(members)) {
      await group.setMembers(members.map(String));
    }

    // Notify updater
    try {
      await Notification.create({
        user_id: req.user?.userId,
        type: "group_updated",
        title: "Group updated",
        message: `Group "${group.name}" has been updated.`,
        metadata: JSON.stringify({ groupId: group.id, groupName: group.name }),
      });
    } catch (e) {
      console.warn("Notification (group_updated) failed:", e.message);
    }
    res.json({ message: "Updated" });
  } catch (e) {
    res.status(500).json({ message: "Failed to update group" });
  }
};

const deleteGroup = async (req, res) => {
  try {
    const id = req.params.id;
    // Fetch group name before deletion
    const toDelete = await Group.findByPk(id);
    const groupName = toDelete?.name;
    const deleted = await Group.destroy({ where: { id } });
    if (!deleted) return res.status(404).json({ message: "Group not found" });
    // Notify deleter
    try {
      await Notification.create({
        user_id: req.user?.userId,
        type: "group_deleted",
        title: "Group deleted",
        message: `Group "${groupName}" has been deleted.`,
        metadata: JSON.stringify({ groupId: id, groupName }),
      });
    } catch (e) {
      console.warn("Notification (group_deleted) failed:", e.message);
    }
    res.json({ message: "Deleted" });
  } catch (e) {
    res.status(500).json({ message: "Failed to delete group" });
  }
};

// Get group by ID with full details
const getGroupById = async (req, res) => {
  try {
    const id = req.params.id;
    const group = await Group.findByPk(id, {
      include: [
        {
          model: User,
          as: "members",
          attributes: ["id", "FirstName", "LastName", "email"],
        },
      ],
    });
    if (!group) return res.status(404).json({ message: "Group not found" });
    const members = Array.isArray(group.members) ? group.members : [];
    const mapped = { 
      id: group.id,
      groupName: group.name,
      description: group.description,
      members: members.map((m) => m.id),
      memberLabels: members.map(
        (m) =>
          `${m.FirstName || ""} ${m.LastName || ""}`.trim() +
          (m.email ? ` (${m.email})` : "")
      ),
      notificationPreferences: group.notification_preferences
        ? JSON.parse(group.notification_preferences)
        : { email: true, push: false, sms: false },
      created_at: group.created_at,
      updated_at: group.updated_at,
    };
    res.json(mapped);
  } catch (e) {
    res.status(500).json({ message: "Failed to load group" });
  }
};

module.exports = {
  listGroups,
  createGroup,
  updateGroup,                                               
  deleteGroup,
  getGroupById,
};
