const { DataTypes } = require("sequelize");
const sequelize = require("../config/sequelize")

const TaskCollaborator = sequelize.define(
  "TaskCollaborator",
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
  },
  {
    tableName: "task_collaborators",
    timestamps: false,
    underscored: true,
    indexes: [
      { fields: ["task_id"] },
      { fields: ["user_id"] },
    ],
  }
);

module.exports = TaskCollaborator;


