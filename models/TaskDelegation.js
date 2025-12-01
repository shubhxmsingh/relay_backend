const { DataTypes } = require('sequelize');
const sequelize = require('../config/sequelize');

const TaskDelegation = sequelize.define(
  'TaskDelegation',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      allowNull: false,
      defaultValue: DataTypes.UUIDV4,
    },
    task_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'tasks', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    delegated_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    },
    delegated_to: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    },
    remark: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    activated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    released_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: 'task_delegations',
    timestamps: false,
    underscored: true,
    indexes: [
      { fields: ['task_id'] },
      { fields: ['delegated_by'] },
      { fields: ['delegated_to'] },
      { fields: ['activated_at'] },
    ],
  }
);

module.exports = TaskDelegation;
