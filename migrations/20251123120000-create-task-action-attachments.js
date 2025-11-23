'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tableName = 'task_action_attachments';

    const tableExists = await queryInterface
      .showAllSchemas()
      .then((schemas) =>
        Array.isArray(schemas)
          ? schemas.some((schema) => {
              if (!schema) return false;
              if (typeof schema === 'string') {
                return schema.toLowerCase() === tableName;
              }
              if (schema.tableName) {
                return schema.tableName.toLowerCase() === tableName;
              }
              if (schema.name) {
                return schema.name.toLowerCase() === tableName;
              }
              return false;
            })
          : false
      )
      .catch(() => false);

    if (tableExists) {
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

    try {
      await queryInterface.addIndex(tableName, ['task_action_id'], {
        name: 'IX_task_action_attachments_action_id',
      });
    } catch (err) {
      console.warn('Failed to create index IX_task_action_attachments_action_id:', err.message);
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
