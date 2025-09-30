const { DataTypes, Sequelize } = require("sequelize");
const sequelize = require("../config/sequelize")

const Designation = sequelize.define(
  "Designation",
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      allowNull: false,
      defaultValue: DataTypes.UUIDV4,
    },
    name: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: true,
    },
    abbreviation: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: Sequelize.literal('GETUTCDATE()'),
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: Sequelize.literal('GETUTCDATE()'),
    },
  },
  {
    tableName: "designations",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
    indexes: [{ unique: true, fields: ["name"] }],
  }
);

module.exports = Designation;



