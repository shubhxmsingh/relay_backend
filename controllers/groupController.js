const { Groups } = require('../models/userModel');

const listGroups = async (req, res) => {
  try {
    const data = await Groups.list();
    // Map to client shape
    const mapped = data.map(g => ({
      id: g.id,
      groupName: g.name,
      description: g.description,
      members: g.members.map(m => m.id),
      memberLabels: g.members.map(m => `${m.FirstName || ''} ${m.LastName || ''}`.trim() + (m.email ? ` (${m.email})` : '')),
      notificationPreferences: g.notification_preferences ? JSON.parse(g.notification_preferences) : { email: true, push: false, sms: false },
      created_at: g.created_at,
      updated_at: g.updated_at
    }));
    res.json(mapped);
  } catch (e) {
    res.status(500).json({ message: 'Failed to load groups' });
  }
};

const createGroup = async (req, res) => {
  try {
    const { groupName, description, members, notificationPreferences, inviteEmails } = req.body;
    if (!groupName || !Array.isArray(members) || members.length === 0) {
      return res.status(400).json({ message: 'Invalid payload' });
    }
    const created_by = req.user?.userId || null;
    const id = await Groups.create({
      name: groupName,
      description: description || null,
      created_by,
      memberIds: members.map(v => parseInt(v, 10)).filter(Number.isFinite),
      notificationPreferences: notificationPreferences || { email: true, push: false, sms: false },
      inviteEmails: inviteEmails || []
    });
    res.status(201).json({ id });
  } catch (e) {
    res.status(500).json({ message: 'Failed to create group' });
  }
};

const updateGroup = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { groupName, description, members, notificationPreferences, inviteEmails } = req.body;
    await Groups.update(id, {
      name: groupName,
      description: description,
      memberIds: Array.isArray(members) ? members.map(v => parseInt(v,10)).filter(Number.isFinite) : undefined,
      notificationPreferences: notificationPreferences,
      inviteEmails: inviteEmails
    });
    res.json({ message: 'Updated' });
  } catch (e) {
    res.status(500).json({ message: 'Failed to update group' });
  }
};

const deleteGroup = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    await Groups.remove(id);
    res.json({ message: 'Deleted' });
  } catch (e) {
    res.status(500).json({ message: 'Failed to delete group' });
  }
};

// Get group by ID with full details
const getGroupById = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const group = await Groups.getById(id);
    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }
    
    const mapped = {
      id: group.id,
      groupName: group.name,
      description: group.description,
      members: group.members.map(m => m.id),
      memberLabels: group.members.map(m => `${m.FirstName || ''} ${m.LastName || ''}`.trim() + (m.email ? ` (${m.email})` : '')),
      notificationPreferences: group.notification_preferences ? JSON.parse(group.notification_preferences) : { email: true, push: false, sms: false },
      created_at: group.created_at,
      updated_at: group.updated_at
    };
    
    res.json(mapped);
  } catch (e) {
    res.status(500).json({ message: 'Failed to load group' });
  }
};

module.exports = { listGroups, createGroup, updateGroup, deleteGroup, getGroupById };


