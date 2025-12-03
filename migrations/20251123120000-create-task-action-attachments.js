'use strict';

async function tableExists(queryInterface, tableName) {
  try {
    // Try to describe the table - if it succeeds, table exists
    await queryInterface.describeTable(tableName);
    return true;
  } catch (err) {
    // Table doesn't exist
    return false;
  }
}

async function indexExists(queryInterface, tableName, indexName) {
  try {
    const [results] = await queryInterface.sequelize.query(
      `SELECT name FROM sys.indexes WHERE name = '${indexName}' AND object_id = OBJECT_ID('${tableName}')`
    );
    return results && results.length > 0;
  } catch (err) {
    return false;
  }
}

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tableName = 'task_action_attachments';

    const exists = await tableExists(queryInterface, tableName);
    if (exists) {
      console.log(`Table ${tableName} already exists, skipping creation.`);
      return;
    }

    await queryInterface.createTable(tableName, {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        allowNull: false,
        defaultValue:
          typeof Sequelize.UUIDV4 === 'function'
            ? Sequelize.UUIDV4
            : Sequelize.literal('(newid())'),
      },
      task_action_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'task_actions', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      file_name: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      original_name: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },
      mime_type: {
        type: Sequelize.STRING(120),
        allowNull: true,
      },
      file_size: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('GETUTCDATE()'),
      },
    });

    const idxName = 'IX_task_action_attachments_action_id';
    const idxExists = await indexExists(queryInterface, tableName, idxName);
    if (!idxExists) {
      try {
        await queryInterface.addIndex(tableName, ['task_action_id'], {
          name: idxName,
        });
      } catch (err) {
        console.warn(`Index ${idxName} may already exist:`, err.message);
      }
    }
  },

  down: async (queryInterface) => {
    const tableName = 'task_action_attachments';
    try {
      await queryInterface.removeIndex(
        tableName,
        'IX_task_action_attachments_action_id'
      );
    } catch (err) {
      console.warn('Failed to remove index IX_task_action_attachments_action_id:', err.message);
    }

    try {
      await queryInterface.dropTable(tableName);
    } catch (err) {
      console.warn('Failed to drop table task_action_attachments:', err.message);
    }
  },
};
