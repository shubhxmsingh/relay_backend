'use strict';

const TASKS_TABLE = 'tasks';
const INDEX_NAME = 'IX_tasks_delegation_parent_id';

async function columnExists(queryInterface, tableName, columnName) {
  try {
    const tableDefinition = await queryInterface.describeTable(tableName);
    return !!tableDefinition[columnName];
  } catch (err) {
    console.warn(`describeTable failed for ${tableName}:`, err?.message);
    return false;
  }
}

async function ensureIndex(queryInterface, tableName, fields, options) {
  const indexName = options?.name;
  try {
    const indexes = await queryInterface.showIndex(tableName);
    if (
      indexName &&
      Array.isArray(indexes) &&
      indexes.some((index) => index.name === indexName)
    ) {
      return;
    }
  } catch (err) {
    console.warn(`showIndex failed for ${tableName}:`, err?.message);
  }
  try {
    await queryInterface.addIndex(tableName, fields, options);
  } catch (err) {
    console.warn(`Failed to create index ${indexName || fields.join('_')}:`, err?.message);
  }
}

async function removeIndexIfExists(queryInterface, tableName, indexName) {
  try {
    const indexes = await queryInterface.showIndex(tableName);
    if (Array.isArray(indexes) && !indexes.some((index) => index.name === indexName)) {
      return;
    }
  } catch (err) {
    console.warn(`showIndex failed before removing ${indexName}:`, err?.message);
  }
  try {
    await queryInterface.removeIndex(tableName, indexName);
  } catch (err) {
    console.warn(`Failed to remove index ${indexName}:`, err?.message);
  }
}

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const hasColumn = await columnExists(
      queryInterface,
      TASKS_TABLE,
      'delegation_parent_id'
    );

    if (!hasColumn) {
      await queryInterface.addColumn(TASKS_TABLE, 'delegation_parent_id', {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: TASKS_TABLE, key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      });
    }

    await ensureIndex(queryInterface, TASKS_TABLE, ['delegation_parent_id'], {
      name: INDEX_NAME,
    });
  },

  down: async (queryInterface) => {
    await removeIndexIfExists(queryInterface, TASKS_TABLE, INDEX_NAME);

    const hasColumn = await columnExists(
      queryInterface,
      TASKS_TABLE,
      'delegation_parent_id'
    );

    if (hasColumn) {
      await queryInterface.removeColumn(
        TASKS_TABLE,
        'delegation_parent_id'
      );
    }
  },
};
