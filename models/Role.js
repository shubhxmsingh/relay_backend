const { DataTypes, Sequelize } = require("sequelize");
const sequelize = require("../config/sequelize")

const Role = sequelize.define(
  "Role",
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      allowNull: false,
      defaultValue: DataTypes.UUIDV4,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    permission_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "permissions", key: "id" },
      onUpdate: "NO ACTION",
      onDelete: "SET NULL",
    },
    assigned_user_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "users", key: "id" },
      onUpdate: "NO ACTION",
      onDelete: "SET NULL",
    },
    managed_user_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "users", key: "id" },
      onUpdate: "NO ACTION",
      onDelete: "SET NULL",
    },
    department_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "departments", key: "id" },
      onUpdate: "NO ACTION",
      onDelete: "SET NULL",
    },
    project_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "projects", key: "id" },
      onUpdate: "NO ACTION",
      onDelete: "SET NULL",
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: Sequelize.literal("getutcdate()"),
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: Sequelize.literal("getutcdate()"),
    },
  },
  {
    tableName: "roles",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
    indexes: [
      { fields: ["permission_id"] },
      { fields: ["assigned_user_id"] },
      { fields: ["managed_user_id"] },
      { fields: ["department_id"] },
      { fields: ["project_id"] },
    ],
  }
);

module.exports = Role;



