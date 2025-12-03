'use strict';

const TASKS_TABLE = 'tasks';
const DELEGATIONS_TABLE = 'task_delegations';

// Check if column exists using SQL Server system tables
async function columnExists(queryInterface, tableName, columnName) {
  try {
    const [results] = await queryInterface.sequelize.query(`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_NAME = '${tableName}' 
      AND COLUMN_NAME = '${columnName}'
    `);
    return results && results.length > 0;
  } catch (err) {
    console.warn(`columnExists check failed for ${tableName}.${columnName}:`, err?.message);
    return false;
  }
}

// Check if table exists using SQL Server system tables
async function tableExists(queryInterface, tableName) {
  try {
    const [results] = await queryInterface.sequelize.query(`
      SELECT TABLE_NAME 
      FROM INFORMATION_SCHEMA.TABLES 
      WHERE TABLE_NAME = '${tableName}'
    `);
    return results && results.length > 0;
  } catch (err) {
    console.warn(`tableExists check failed for ${tableName}:`, err?.message);
    return false;
  }
}

// Check if index exists
async function indexExists(queryInterface, tableName, indexName) {
  try {
    const [results] = await queryInterface.sequelize.query(`
      SELECT name FROM sys.indexes 
      WHERE name = '${indexName}' 
      AND object_id = OBJECT_ID('${tableName}')
    `);
    return results && results.length > 0;
  } catch (err) {
    return false;
  }
}

// Add column if it doesn't exist (without foreign key first, add FK separately)
async function addColumnSafe(queryInterface, tableName, columnName, columnDef) {
  const exists = await columnExists(queryInterface, tableName, columnName);
  if (exists) {
    console.log(`Column ${columnName} already exists in ${tableName}, skipping.`);
    return true;
  }
  try {
    // Remove references for initial creation to avoid FK issues
    const simpleDef = { ...columnDef };
    delete simpleDef.references;
    delete simpleDef.onUpdate;
    delete simpleDef.onDelete;
    
    await queryInterface.addColumn(tableName, columnName, simpleDef);
    console.log(`Added column ${columnName} to ${tableName}`);
    return true;
  } catch (err) {
    console.warn(`Failed to add column ${columnName}:`, err?.message);
    return false;
  }
}

// Add index safely
async function addIndexSafe(queryInterface, tableName, columns, indexName) {
  // First check if column exists
  for (const col of columns) {
    const colExists = await columnExists(queryInterface, tableName, col);
    if (!colExists) {
      console.log(`Column ${col} doesn't exist in ${tableName}, skipping index ${indexName}`);
      return;
    }
  }
  
  const exists = await indexExists(queryInterface, tableName, indexName);
  if (exists) {
    console.log(`Index ${indexName} already exists, skipping.`);
    return;
  }
  try {
    await queryInterface.addIndex(tableName, columns, { name: indexName });
    console.log(`Created index ${indexName}`);
  } catch (err) {
    console.warn(`Failed to create index ${indexName}:`, err?.message);
  }
}

// Remove index safely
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

// Remove column safely
async function removeColumnSafe(queryInterface, tableName, columnName) {
  const exists = await columnExists(queryInterface, tableName, columnName);
  if (!exists) {
    console.log(`Column ${columnName} doesn't exist in ${tableName}, skipping removal.`);
    return;
  }
  try {
    await queryInterface.removeColumn(tableName, columnName);
  } catch (err) {
    console.warn(`Failed to remove column ${columnName}:`, err?.message);
  }
}

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Add columns to tasks table
    await addColumnSafe(queryInterface, TASKS_TABLE, 'delegated_by', {
      type: Sequelize.UUID,
      allowNull: true,
    });

    await addColumnSafe(queryInterface, TASKS_TABLE, 'delegated_to', {
      type: Sequelize.UUID,
      allowNull: true,
    });

    await addColumnSafe(queryInterface, TASKS_TABLE, 'delegated_at', {
      type: Sequelize.DATE,
      allowNull: true,
    });

    await addColumnSafe(queryInterface, TASKS_TABLE, 'delegation_note', {
      type: Sequelize.TEXT,
      allowNull: true,
    });

    // Add indexes for tasks table
    await addIndexSafe(queryInterface, TASKS_TABLE, ['delegated_by'], 'IX_tasks_delegated_by');
    await addIndexSafe(queryInterface, TASKS_TABLE, ['delegated_to'], 'IX_tasks_delegated_to');
    await addIndexSafe(queryInterface, TASKS_TABLE, ['delegated_at'], 'IX_tasks_delegated_at');

    // Create task_delegations table if it doesn't exist
    const delegationsExists = await tableExists(queryInterface, DELEGATIONS_TABLE);

    if (!delegationsExists) {
      console.log(`Creating table ${DELEGATIONS_TABLE}...`);
      await queryInterface.createTable(DELEGATIONS_TABLE, {
        id: {
          type: Sequelize.UUID,
          primaryKey: true,
          allowNull: false,
          defaultValue: Sequelize.literal('(newid())'),
        },
        task_id: {
          type: Sequelize.UUID,
          allowNull: false,
        },
        delegated_by: {
          type: Sequelize.UUID,
          allowNull: true,
        },
        delegated_to: {
          type: Sequelize.UUID,
          allowNull: false,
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
      console.log(`Created table ${DELEGATIONS_TABLE}`);

      // Add indexes for delegations table
      await addIndexSafe(queryInterface, DELEGATIONS_TABLE, ['task_id'], 'IX_task_delegations_task_id');
      await addIndexSafe(queryInterface, DELEGATIONS_TABLE, ['delegated_to'], 'IX_task_delegations_delegated_to');
      await addIndexSafe(queryInterface, DELEGATIONS_TABLE, ['delegated_by'], 'IX_task_delegations_delegated_by');
      await addIndexSafe(queryInterface, DELEGATIONS_TABLE, ['activated_at'], 'IX_task_delegations_activated_at');
    } else {
      console.log(`Table ${DELEGATIONS_TABLE} already exists, skipping creation.`);
    }

    console.log('Migration 20251202090000-add-task-delegation-support completed.');
  },

  down: async (queryInterface) => {
    // Remove indexes from tasks table
    await removeIndexSafe(queryInterface, TASKS_TABLE, 'IX_tasks_delegated_by');
    await removeIndexSafe(queryInterface, TASKS_TABLE, 'IX_tasks_delegated_to');
    await removeIndexSafe(queryInterface, TASKS_TABLE, 'IX_tasks_delegated_at');

    // Remove columns from tasks table
    await removeColumnSafe(queryInterface, TASKS_TABLE, 'delegated_by');
    await removeColumnSafe(queryInterface, TASKS_TABLE, 'delegated_to');
    await removeColumnSafe(queryInterface, TASKS_TABLE, 'delegated_at');
    await removeColumnSafe(queryInterface, TASKS_TABLE, 'delegation_note');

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
        console.log(`Dropped table ${DELEGATIONS_TABLE}`);
      } catch (err) {
        console.warn('Failed to drop table task_delegations:', err?.message);
      }
    }
  },
};
