'use strict';

const TASKS_TABLE = 'tasks';
const DELEGATIONS_TABLE = 'task_delegations';

async function describeTableSafe(queryInterface, tableName) {
  try {
    return await queryInterface.describeTable(tableName);
  } catch (err) {
    console.warn(`describeTable failed for ${tableName}:`, err?.message);
    return null;
  }
}

async function tableExists(queryInterface, tableName) {
  const desc = await describeTableSafe(queryInterface, tableName);
  return desc !== null && Object.keys(desc).length > 0;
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

async function addIndexSafe(queryInterface, tableName, columns, indexName) {
  const exists = await indexExists(queryInterface, tableName, indexName);
  if (exists) {
    console.log(`Index ${indexName} already exists, skipping.`);
    return;
  }
  try {
    await queryInterface.addIndex(tableName, columns, { name: indexName });
  } catch (err) {
    console.warn(`Failed to create index ${indexName}:`, err?.message);
  }
}

async function removeIndexSafe(queryInterface, tableName, indexName) {
  const exists = await indexExists(queryInterface, tableName, indexName);
  if (!exists) {
    console.log(`Index ${indexName} does not exist, skipping removal.`);
    return;
  }
  try {
    await queryInterface.removeIndex(tableName, indexName);
  } catch (err) {
    console.warn(`Failed to remove index ${indexName}:`, err?.message);
  }
}

async function addColumnIfMissing(queryInterface, tableName, columnName, columnDef) {
  const tableDefinition = await describeTableSafe(queryInterface, tableName);
  if (!tableDefinition) {
    console.warn(`Table ${tableName} does not exist, cannot add column ${columnName}`);
    return;
  }
  if (!tableDefinition[columnName]) {
    try {
      await queryInterface.addColumn(tableName, columnName, columnDef);
      console.log(`Added column ${columnName} to ${tableName}`);
    } catch (err) {
      console.warn(`Failed to add column ${columnName}:`, err?.message);
    }
  } else {
    console.log(`Column ${columnName} already exists in ${tableName}`);
  }
}

async function removeColumnIfExists(queryInterface, tableName, columnName) {
  const tableDefinition = await describeTableSafe(queryInterface, tableName);
  if (!tableDefinition) return;
  if (tableDefinition[columnName]) {
    try {
      await queryInterface.removeColumn(tableName, columnName);
    } catch (err) {
      console.warn(`Failed to remove column ${columnName}:`, err?.message);
    }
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

    await addIndexSafe(queryInterface, TASKS_TABLE, ['delegated_by'], 'IX_tasks_delegated_by');
    await addIndexSafe(queryInterface, TASKS_TABLE, ['delegated_to'], 'IX_tasks_delegated_to');
    await addIndexSafe(queryInterface, TASKS_TABLE, ['delegated_at'], 'IX_tasks_delegated_at');

    const delegationsTableExists = await tableExists(queryInterface, DELEGATIONS_TABLE);

    if (!delegationsTableExists) {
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

      await addIndexSafe(queryInterface, DELEGATIONS_TABLE, ['task_id'], 'IX_task_delegations_task_id');
      await addIndexSafe(queryInterface, DELEGATIONS_TABLE, ['delegated_to'], 'IX_task_delegations_delegated_to');
      await addIndexSafe(queryInterface, DELEGATIONS_TABLE, ['delegated_by'], 'IX_task_delegations_delegated_by');
      await addIndexSafe(queryInterface, DELEGATIONS_TABLE, ['activated_at'], 'IX_task_delegations_activated_at');
    } else {
      console.log(`Table ${DELEGATIONS_TABLE} already exists, skipping creation.`);
    }
  },

  down: async (queryInterface) => {
    // Remove indexes from tasks table
    await removeIndexSafe(queryInterface, TASKS_TABLE, 'IX_tasks_delegated_by');
    await removeIndexSafe(queryInterface, TASKS_TABLE, 'IX_tasks_delegated_to');
    await removeIndexSafe(queryInterface, TASKS_TABLE, 'IX_tasks_delegated_at');

    // Remove columns from tasks table
    await removeColumnIfExists(queryInterface, TASKS_TABLE, 'delegated_by');
    await removeColumnIfExists(queryInterface, TASKS_TABLE, 'delegated_to');
    await removeColumnIfExists(queryInterface, TASKS_TABLE, 'delegated_at');
    await removeColumnIfExists(queryInterface, TASKS_TABLE, 'delegation_note');

    // Remove indexes from delegations table
    await removeIndexSafe(queryInterface, DELEGATIONS_TABLE, 'IX_task_delegations_task_id');
    await removeIndexSafe(queryInterface, DELEGATIONS_TABLE, 'IX_task_delegations_delegated_to');
    await removeIndexSafe(queryInterface, DELEGATIONS_TABLE, 'IX_task_delegations_delegated_by');
    await removeIndexSafe(queryInterface, DELEGATIONS_TABLE, 'IX_task_delegations_activated_at');

    // Drop delegations table
    const exists = await tableExists(queryInterface, DELEGATIONS_TABLE);
    if (exists) {
      try {
        await queryInterface.dropTable(DELEGATIONS_TABLE);
      } catch (err) {
        console.warn('Failed to drop table task_delegations:', err?.message);
      }
    }
  },
};
