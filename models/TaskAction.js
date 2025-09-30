const { DataTypes, Sequelize } = require("sequelize");
const sequelize = require("../config/sequelize")

const TaskAction = sequelize.define(
  "TaskAction",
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
      references: { model: "tasks", key: "id" },
      onUpdate: "NO ACTION",
      onDelete: "CASCADE",
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "users", key: "id" },
      onUpdate: "NO ACTION",
      onDelete: "NO ACTION",
    },
    action: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: Sequelize.literal('GETUTCDATE()'),
    },
  },
  {
    tableName: "task_actions",
    timestamps: false,
    underscored: true,
    indexes: [
      { fields: ["task_id"] },
      { fields: ["user_id"] },
      { fields: ["action"] },
    ],
  }
);

module.exports = TaskAction;


