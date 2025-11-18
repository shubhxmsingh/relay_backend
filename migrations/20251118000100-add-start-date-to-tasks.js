'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('tasks', 'start_date', {
      type: Sequelize.DATEONLY,
      allowNull: true,
      comment: 'Optional start date for task scheduling',
    });

    await queryInterface.addIndex('tasks', ['start_date']);
  },

  down: async (queryInterface) => {
    await queryInterface.removeIndex('tasks', ['start_date']);
    await queryInterface.removeColumn('tasks', 'start_date');
  },
};
