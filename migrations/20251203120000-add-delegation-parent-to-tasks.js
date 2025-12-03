'use strict';

const TASKS_TABLE = 'tasks';
const INDEX_NAME = 'IX_tasks_delegation_parent_id';

// SQL Server compatible column existence check
async function columnExists(queryInterface, tableName, columnName) {
  try {
    const result = await queryInterface.sequelize.query(
      `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_NAME = :tableName AND COLUMN_NAME = :columnName`,
      {
        replacements: { tableName, columnName },
        type: queryInterface.sequelize.QueryTypes.SELECT
      }
    );
    return result && result.length > 0;
  } catch (err) {
    console.warn(`columnExists check failed for ${tableName}.${columnName}:`, err?.message);
    return false;
  }
}

// SQL Server compatible index existence check
async function indexExists(queryInterface, tableName, indexName) {
  try {
    const result = await queryInterface.sequelize.query(
      `SELECT 1 FROM sys.indexes 
       WHERE name = :indexName 
       AND object_id = OBJECT_ID(:tableName)`,
      {
        replacements: { indexName, tableName },
        type: queryInterface.sequelize.QueryTypes.SELECT
      }
    );
    return result && result.length > 0;
  } catch (err) {
    console.warn(`indexExists check failed for ${indexName}:`, err?.message);
    return false;
  }
}

// Safe column addition for SQL Server
async function addColumnSafe(queryInterface, tableName, columnName, columnDef) {
  const exists = await columnExists(queryInterface, tableName, columnName);
  if (exists) {
    console.log(`Column ${columnName} already exists in ${tableName}, skipping.`);
    return;
  }
  try {
    await queryInterface.addColumn(tableName, columnName, columnDef);
    console.log(`Added column ${columnName} to ${tableName}`);
  } catch (err) {
    console.error(`Failed to add column ${columnName}:`, err?.message);
    throw err;
  }
}

// Safe index addition for SQL Server
async function addIndexSafe(queryInterface, tableName, columnName, indexName) {
  // First check if column exists
  const colExists = await columnExists(queryInterface, tableName, columnName);
  if (!colExists) {
    console.log(`Column ${columnName} does not exist in ${tableName}, skipping index ${indexName}.`);
    return;
  }
  
  const idxExists = await indexExists(queryInterface, tableName, indexName);
  if (idxExists) {
    console.log(`Index ${indexName} already exists, skipping.`);
    return;
  }
  try {
    await queryInterface.addIndex(tableName, [columnName], { name: indexName });
    console.log(`Created index ${indexName}`);
  } catch (err) {
    console.error(`Failed to create index ${indexName}:`, err?.message);
  }
}

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Add delegation_parent_id column (without FK reference to avoid constraint issues)
    await addColumnSafe(queryInterface, TASKS_TABLE, 'delegation_parent_id', {
      type: Sequelize.UUID,
      allowNull: true
    });

    // Add index on delegation_parent_id
    await addIndexSafe(queryInterface, TASKS_TABLE, 'delegation_parent_id', INDEX_NAME);

    console.log('Migration 20251203120000-add-delegation-parent-to-tasks completed.');
  },

  down: async (queryInterface) => {
    // Remove index first
    const idxExists = await indexExists(queryInterface, TASKS_TABLE, INDEX_NAME);
    if (idxExists) {
      try {
        await queryInterface.removeIndex(TASKS_TABLE, INDEX_NAME);
        console.log(`Removed index ${INDEX_NAME}`);
      } catch (err) {
        console.warn(`Failed to remove index ${INDEX_NAME}:`, err?.message);
      }
    }

    // Remove column
    const colExists = await columnExists(queryInterface, TASKS_TABLE, 'delegation_parent_id');
    if (colExists) {
      try {
        await queryInterface.removeColumn(TASKS_TABLE, 'delegation_parent_id');
        console.log('Removed column delegation_parent_id');
      } catch (err) {
        console.warn('Failed to remove column delegation_parent_id:', err?.message);
      }
    }
  },
};
