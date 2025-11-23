const { DataTypes } = require("sequelize");
const sequelize = require("../config/sequelize");

const TaskActionAttachment = sequelize.define(
  "TaskActionAttachment",
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      allowNull: false,
      defaultValue: DataTypes.UUIDV4,
    },
    task_action_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "task_actions", key: "id" },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    file_name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    original_name: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    mime_type: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    file_size: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "task_action_attachments",
    timestamps: false,
    underscored: true,
    indexes: [{ fields: ["task_action_id"] }],
  }
);

module.exports = TaskActionAttachment;
