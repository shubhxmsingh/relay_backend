const { DataTypes, Sequelize } = require('sequelize');
const sequelize = require("../config/sequelize")

const GroupMember = sequelize.define('GroupMember', {
    group_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'groups', key: 'id' },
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
      defaultValue: DataTypes.NOW,
    },
  }, {
    tableName: 'group_members',
    timestamps: false,
    underscored: true,
  });

module.exports = GroupMember;




