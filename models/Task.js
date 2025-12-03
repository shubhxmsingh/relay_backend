const { DataTypes } = require('sequelize');
const sequelize = require("../config/sequelize")

const Task = sequelize.define('Task', {
  id: {
    type: DataTypes.UUID,
    primaryKey: true,
    allowNull: false,
    defaultValue: DataTypes.UUIDV4,
  },
  title: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT, // NVARCHAR(MAX)
    allowNull: true,
  },
  project_id: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'projects', key: 'id' },
    onUpdate: 'CASCADE',
    onDelete: 'SET NULL',
  },
  assigned_by: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onUpdate: 'CASCADE',
    onDelete: 'CASCADE',
  },
  assigned_to: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onUpdate: 'CASCADE',
    onDelete: 'CASCADE',
  },
  status: {
    type: DataTypes.STRING(30),
    allowNull: false,
  },
  due_date: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  start_date: {
    type: DataTypes.DATEONLY,
    allowNull: true,
  },
  kpi: { type: DataTypes.STRING(100), allowNull: true },
  file_attachment: { type: DataTypes.STRING(510), allowNull: true },
  synced_to_google: { type: DataTypes.BOOLEAN, allowNull: true, defaultValue: false },
  google_task_id: { type: DataTypes.STRING, allowNull: true },
  google_event_id: { type: DataTypes.STRING, allowNull: true },
  statusRemark: { type: DataTypes.TEXT, allowNull: true },
  delegated_by: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onUpdate: 'CASCADE',
    onDelete: 'SET NULL',
  },
  delegated_to: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onUpdate: 'CASCADE',
    onDelete: 'SET NULL',
  },
  delegated_at: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  delegation_note: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  delegation_parent_id: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'tasks', key: 'id' },
    onUpdate: 'CASCADE',
    onDelete: 'SET NULL',
    comment: 'Parent task id for delegated child tasks',
  },
  created_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
  },
  updated_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
  },
  priority: {
    type: DataTypes.STRING(60),
    allowNull: true,
  },
  group_id: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'groups', key: 'id' },
    onUpdate: 'CASCADE',
    onDelete: 'SET NULL',
    comment: 'Group ID if this task is assigned to multiple users',
  },
  delegation_parent_id: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'tasks', key: 'id' },
    onUpdate: 'CASCADE',
    onDelete: 'SET NULL',
    comment: 'Parent task when created via delegation',
  },
}, {
  tableName: 'tasks',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  underscored: true,
  indexes: [
    { fields: ['assigned_to', 'status'] },
    { fields: ['assigned_by', 'status'] },
    { fields: ['project_id'] },
    { fields: ['due_date'] },
    { fields: ['start_date'] },
    { fields: ['group_id'] },
    { fields: ['delegated_by'] },
    { fields: ['delegated_to'] },
    { fields: ['delegated_at'] },
    { fields: ['delegation_parent_id'] },
  ],
});
module.exports = Task;




