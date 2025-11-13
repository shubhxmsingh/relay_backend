module.exports = {
  up: async (queryInterface, Sequelize) => {
    let tableDefinition;
    try {
      tableDefinition = await queryInterface.describeTable('YesNo');
    } catch (error) {
      console.warn('YesNo table not found, skipping add isArchived column.');
      return;
    }

    if (!tableDefinition || !tableDefinition.isArchived) {
      await queryInterface.addColumn('YesNo', 'isArchived', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        comment: 'Soft delete flag to hide Daily Checklist items while keeping history',
      });

      try {
        await queryInterface.addIndex('YesNo', ['recurrenceGroupId', 'occurrenceDate', 'isArchived'], {
          name: 'IX_YesNo_RecurrenceDateArchived',
        });
      } catch (indexError) {
        console.warn('Index IX_YesNo_RecurrenceDateArchived could not be created:', indexError.message);
      }
    }
  },

  down: async (queryInterface) => {
    try {
      await queryInterface.removeIndex('YesNo', 'IX_YesNo_RecurrenceDateArchived');
    } catch (indexError) {
      console.warn('Index IX_YesNo_RecurrenceDateArchived removal failed:', indexError.message);
    }

    try {
      await queryInterface.removeColumn('YesNo', 'isArchived');
    } catch (columnError) {
      console.warn('Column isArchived removal failed:', columnError.message);
    }
  },
};
