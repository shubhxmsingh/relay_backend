'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Add group_id column to tasks table (for multi-user task groups)
    await queryInterface.addColumn('tasks', 'group_id', {
      type: Sequelize.UUID,
      allowNull: true,
      references: { model: 'groups', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
      comment: 'Group ID if this task is assigned to multiple users'
    });

    // Add index for quick lookups
    await queryInterface.addIndex('tasks', ['group_id']);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeIndex('tasks', ['group_id']);
    await queryInterface.removeColumn('tasks', 'group_id');
  }
};
