const { DataTypes, Sequelize } = require('sequelize');
const sequelize = require("../config/sequelize")


 const ProjectMember = sequelize.define('ProjectMember', {
    project_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'projects', key: 'id' },
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      primaryKey: true,
    },
    added_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: Sequelize.literal('getutcdate()'),
    },
  }, {
    tableName: 'project_members',
    timestamps: false,
    underscored: true,
  });
  
module.exports = ProjectMember;




