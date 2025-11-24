'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    try {
      // Add group_id column to tasks table
      await queryInterface.addColumn('tasks', 'group_id', {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'groups', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      });

      // Add is_group_task column to tasks table
      await queryInterface.addColumn('tasks', 'is_group_task', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      });

      // Make assigned_to nullable for multi-user assignments
      await queryInterface.changeColumn('tasks', 'assigned_to', {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      });

      console.log('✅ Migration completed: Added group_id and is_group_task columns to tasks');
    } catch (error) {
      console.error('❌ Migration failed:', error);
      throw error;
    }
  },

  down: async (queryInterface, Sequelize) => {
    try {
      // Revert changes
      await queryInterface.removeColumn('tasks', 'group_id');
      await queryInterface.removeColumn('tasks', 'is_group_task');

      // Make assigned_to NOT NULL again
      await queryInterface.changeColumn('tasks', 'assigned_to', {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      });

      console.log('✅ Migration reverted');
    } catch (error) {
      console.error('❌ Migration revert failed:', error);
      throw error;
    }
  },
};
