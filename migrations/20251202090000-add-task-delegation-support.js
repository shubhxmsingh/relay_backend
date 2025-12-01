'use strict';

const TASKS_TABLE = 'tasks';
const DELEGATIONS_TABLE = 'task_delegations';

async function describeTableSafe(queryInterface, tableName) {
  try {
    return await queryInterface.describeTable(tableName);
  } catch (err) {
    console.warn(`describeTable failed for ${tableName}:`, err?.message);
    return {};
  }
}

async function addColumnIfMissing(queryInterface, tableName, columnName, columnDef) {
  const tableDefinition = await describeTableSafe(queryInterface, tableName);
  if (!tableDefinition[columnName]) {
    await queryInterface.addColumn(tableName, columnName, columnDef);
  }
}

async function removeColumnIfExists(queryInterface, tableName, columnName) {
  const tableDefinition = await describeTableSafe(queryInterface, tableName);
  if (tableDefinition[columnName]) {
    await queryInterface.removeColumn(tableName, columnName);
  }
}

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await addColumnIfMissing(queryInterface, TASKS_TABLE, 'delegated_by', {
      type: Sequelize.UUID,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });

    await addColumnIfMissing(queryInterface, TASKS_TABLE, 'delegated_to', {
      type: Sequelize.UUID,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });

    await addColumnIfMissing(queryInterface, TASKS_TABLE, 'delegated_at', {
      type: Sequelize.DATE,
      allowNull: true,
    });

    await addColumnIfMissing(queryInterface, TASKS_TABLE, 'delegation_note', {
      type: Sequelize.TEXT,
      allowNull: true,
    });

    try {
      await queryInterface.addIndex(TASKS_TABLE, ['delegated_by'], {
        name: 'IX_tasks_delegated_by',
      });
    } catch (err) {
      console.warn('Failed to create index IX_tasks_delegated_by:', err?.message);
    }

    try {
      await queryInterface.addIndex(TASKS_TABLE, ['delegated_to'], {
        name: 'IX_tasks_delegated_to',
      });
    } catch (err) {
      console.warn('Failed to create index IX_tasks_delegated_to:', err?.message);
    }

    try {
      await queryInterface.addIndex(TASKS_TABLE, ['delegated_at'], {
        name: 'IX_tasks_delegated_at',
      });
    } catch (err) {
      console.warn('Failed to create index IX_tasks_delegated_at:', err?.message);
    }

    const tableExists = await queryInterface
      .showAllSchemas()
      .then((schemas) =>
        Array.isArray(schemas)
          ? schemas.some((schema) => {
              if (!schema) return false;
              if (typeof schema === 'string') {
                return schema.toLowerCase() === DELEGATIONS_TABLE;
              }
              if (schema.tableName) {
                return schema.tableName.toLowerCase() === DELEGATIONS_TABLE;
              }
              if (schema.name) {
                return schema.name.toLowerCase() === DELEGATIONS_TABLE;
              }
              return false;
            })
          : false
      )
      .catch(() => false);

    if (!tableExists) {
      await queryInterface.createTable(DELEGATIONS_TABLE, {
        id: {
          type: Sequelize.UUID,
          primaryKey: true,
          allowNull: false,
          defaultValue:
            typeof Sequelize.UUIDV4 === 'function'
              ? Sequelize.UUIDV4
              : Sequelize.literal('(newid())'),
        },
        task_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: 'tasks', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'CASCADE',
        },
        delegated_by: {
          type: Sequelize.UUID,
          allowNull: true,
          references: { model: 'users', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'SET NULL',
        },
        delegated_to: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: 'users', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'SET NULL',
        },
        remark: {
          type: Sequelize.TEXT,
          allowNull: true,
        },
        activated_at: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('GETUTCDATE()'),
        },
        released_at: {
          type: Sequelize.DATE,
          allowNull: true,
        },
        created_at: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('GETUTCDATE()'),
        },
      });

      try {
        await queryInterface.addIndex(DELEGATIONS_TABLE, ['task_id'], {
          name: 'IX_task_delegations_task_id',
        });
      } catch (err) {
        console.warn('Failed to create index IX_task_delegations_task_id:', err?.message);
      }

      try {
        await queryInterface.addIndex(DELEGATIONS_TABLE, ['delegated_to'], {
          name: 'IX_task_delegations_delegated_to',
        });
      } catch (err) {
        console.warn('Failed to create index IX_task_delegations_delegated_to:', err?.message);
      }

      try {
        await queryInterface.addIndex(DELEGATIONS_TABLE, ['delegated_by'], {
          name: 'IX_task_delegations_delegated_by',
        });
      } catch (err) {
        console.warn('Failed to create index IX_task_delegations_delegated_by:', err?.message);
      }

      try {
        await queryInterface.addIndex(DELEGATIONS_TABLE, ['activated_at'], {
          name: 'IX_task_delegations_activated_at',
        });
      } catch (err) {
        console.warn('Failed to create index IX_task_delegations_activated_at:', err?.message);
      }
    }
  },

  down: async (queryInterface) => {
    try {
      await queryInterface.removeIndex(TASKS_TABLE, 'IX_tasks_delegated_by');
    } catch (err) {
      console.warn('Failed to remove index IX_tasks_delegated_by:', err?.message);
    }

    try {
      await queryInterface.removeIndex(TASKS_TABLE, 'IX_tasks_delegated_to');
    } catch (err) {
      console.warn('Failed to remove index IX_tasks_delegated_to:', err?.message);
    }

    try {
      await queryInterface.removeIndex(TASKS_TABLE, 'IX_tasks_delegated_at');
    } catch (err) {
      console.warn('Failed to remove index IX_tasks_delegated_at:', err?.message);
    }

    await removeColumnIfExists(queryInterface, TASKS_TABLE, 'delegated_by');
    await removeColumnIfExists(queryInterface, TASKS_TABLE, 'delegated_to');
    await removeColumnIfExists(queryInterface, TASKS_TABLE, 'delegated_at');
    await removeColumnIfExists(queryInterface, TASKS_TABLE, 'delegation_note');

    try {
      await queryInterface.removeIndex(DELEGATIONS_TABLE, 'IX_task_delegations_task_id');
    } catch (err) {
      console.warn('Failed to remove index IX_task_delegations_task_id:', err?.message);
    }

    try {
      await queryInterface.removeIndex(DELEGATIONS_TABLE, 'IX_task_delegations_delegated_to');
    } catch (err) {
      console.warn('Failed to remove index IX_task_delegations_delegated_to:', err?.message);
    }

    try {
      await queryInterface.removeIndex(DELEGATIONS_TABLE, 'IX_task_delegations_delegated_by');
    } catch (err) {
      console.warn('Failed to remove index IX_task_delegations_delegated_by:', err?.message);
    }

    try {
      await queryInterface.removeIndex(DELEGATIONS_TABLE, 'IX_task_delegations_activated_at');
    } catch (err) {
      console.warn('Failed to remove index IX_task_delegations_activated_at:', err?.message);
    }

    try {
      await queryInterface.dropTable(DELEGATIONS_TABLE);
    } catch (err) {
      console.warn('Failed to drop table task_delegations:', err?.message);
    }
  },
};
