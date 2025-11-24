module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Check if table exists first
    const tableExists = await queryInterface.sequelize.query(
      `SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'YesNos'`
    );

    if (tableExists.length === 0) {
      console.log('YesNo table does not exist. It will be created by Sequelize sync.');
      return;
    }

    const table = await queryInterface.describeTable('YesNo');
    
    // Add missing columns if they don't exist
    const columnsToAdd = [
      {
        name: 'recurrenceGroupId',
        type: Sequelize.UUID,
        allowNull: true,
        comment: 'Groups recurring Yes/No items together'
      },
      {
        name: 'occurrenceDate',
        type: Sequelize.DATE,
        allowNull: true,
        comment: 'Date of this occurrence'
      },
      {
        name: 'isRecurring',
        type: Sequelize.BOOLEAN,
        defaultValue: false,
        comment: 'Whether this is a recurring item'
      },
      {
        name: 'plannedFromTime',
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Planned start time'
      },
      {
        name: 'plannedToTime',
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Planned end time'
      },
      {
        name: 'planningStatus',
        type: Sequelize.ENUM('pending', 'saved'),
        defaultValue: 'pending',
        comment: 'Planning status'
      },
      {
        name: 'actualSubject',
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Actual subject completed'
      },
      {
        name: 'actualFromTime',
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Actual start time'
      },
      {
        name: 'actualToTime',
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Actual end time'
      },
      {
        name: 'plannedQty',
        type: Sequelize.DECIMAL(10, 2),
        allowNull: true,
        comment: 'Planned Quantity'
      },
      {
        name: 'actualQty',
        type: Sequelize.DECIMAL(10, 2),
        allowNull: true,
        comment: 'Actual Quantity'
      },
      {
        name: 'qtyDifference',
        type: Sequelize.DECIMAL(10, 2),
        allowNull: true,
        comment: 'Quantity difference'
      },
      {
        name: 'marks',
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Marks or notes'
      },
      {
        name: 'yesStatus',
        type: Sequelize.BOOLEAN,
        defaultValue: null,
        comment: 'Mark as Yes'
      },
      {
        name: 'noStatus',
        type: Sequelize.BOOLEAN,
        defaultValue: null,
        comment: 'Mark as No'
      },
      {
        name: 'executionStatus',
        type: Sequelize.ENUM('pending', 'in-progress', 'completed'),
        defaultValue: 'pending',
        comment: 'Execution status'
      },
      {
        name: 'executionDate',
        type: Sequelize.DATE,
        allowNull: true,
        comment: 'Date of execution'
      }
    ];

    for (const column of columnsToAdd) {
      if (!table[column.name]) {
        try {
          await queryInterface.addColumn('YesNo', column.name, {
            type: column.type,
            allowNull: column.allowNull,
            defaultValue: column.defaultValue,
            comment: column.comment
          });
          console.log(`Added column: ${column.name}`);
        } catch (error) {
          console.error(`Error adding column ${column.name}:`, error.message);
        }
      }
    }
  },

  down: async (queryInterface, Sequelize) => {
    // Rollback migration if needed
    const columnsToRemove = [
      'recurrenceGroupId', 'occurrenceDate', 'isRecurring',
      'plannedFromTime', 'plannedToTime', 'planningStatus',
      'actualSubject', 'actualFromTime', 'actualToTime',
      'plannedQty', 'actualQty', 'qtyDifference', 'marks',
      'yesStatus', 'noStatus', 'executionStatus', 'executionDate'
    ];

    for (const column of columnsToRemove) {
      try {
        await queryInterface.removeColumn('YesNo', column);
      } catch (error) {
        console.error(`Error removing column ${column}:`, error.message);
      }
    }
  }
};
