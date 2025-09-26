const { DataTypes, Sequelize } = require('sequelize');
const sequelize = require("../config/sequelize")

const Notification = sequelize.define('Notification', {
  id: { type: DataTypes.UUID, primaryKey: true, allowNull: false,defaultValue:DataTypes.UUIDV4 },
  user_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' } },
  type: { type: DataTypes.STRING(50), allowNull: false },
  title: { type: DataTypes.STRING(255), allowNull: false },
  message: { type: DataTypes.TEXT, allowNull: true },
  priority: { type: DataTypes.STRING(20), allowNull: true, defaultValue: 'normal' },
  task_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'tasks', key: 'id' } },
  task_title: { type: DataTypes.STRING(255), allowNull: true },
  metadata: { type: DataTypes.TEXT, allowNull: true },
  is_read: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('getutcdate()') },
  updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('getutcdate()') },
}, {
  tableName: 'notifications',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  underscored: true,
  indexes: [
    { fields: ['user_id', 'created_at'] },
    { where: { is_read: false }, fields: ['user_id', 'is_read'] },
  ],
});

module.exports = Notification;



