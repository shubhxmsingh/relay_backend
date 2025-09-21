/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function(knex) {
  // Add statusRemark column to tasks table if it doesn't exist
  const hasStatusRemark = await knex.schema.hasColumn('tasks', 'statusRemark');
  if (!hasStatusRemark) {
    await knex.schema.alterTable('tasks', (table) => {
      table.text('statusRemark').nullable().comment('Status change remarks');
    });
  }
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function(knex) {
  const hasStatusRemark = await knex.schema.hasColumn('tasks', 'statusRemark');
  if (hasStatusRemark) {
    await knex.schema.alterTable('tasks', (table) => {
      table.dropColumn('statusRemark');
    });
  }
};
