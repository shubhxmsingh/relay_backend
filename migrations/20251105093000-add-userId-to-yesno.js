module.exports = {
  up: async (queryInterface, Sequelize) => {
    let tableDefinition;
    try {
      tableDefinition = await queryInterface.describeTable('YesNo');
    } catch (error) {
      console.warn('YesNo table not found, skipping add userId column.');
      return;
    }

    if (!tableDefinition.userId) {
      await queryInterface.addColumn('YesNo', 'userId', {
        type: Sequelize.UUID,
        allowNull: true,
        comment: 'Owner of this Yes/No entry',
      });

      try {
        await queryInterface.addIndex('YesNo', ['userId'], {
          name: 'IX_YesNo_userId',
        });
      } catch (indexError) {
        console.warn('Index IX_YesNo_userId could not be created:', indexError.message);
      }
    }
  },

  down: async (queryInterface) => {
    try {
      await queryInterface.removeIndex('YesNo', 'IX_YesNo_userId');
    } catch (indexError) {
      console.warn('Index IX_YesNo_userId removal failed:', indexError.message);
    }

    try {
      await queryInterface.removeColumn('YesNo', 'userId');
    } catch (columnError) {
      console.warn('Column userId removal failed:', columnError.message);
    }
  },
};
