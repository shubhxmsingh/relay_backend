/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function(knex) {
  // Example: ensure Google sync columns exist on tasks (idempotent-ish)
  const hasSynced = await knex.schema.hasColumn('tasks', 'synced_to_google');
  if (!hasSynced) {
    await knex.schema.alterTable('tasks', (table) => {
      table.specificType('synced_to_google', 'bit').notNullable().defaultTo(0);
    });
  }

  const hasGoogleTaskId = await knex.schema.hasColumn('tasks', 'google_task_id');
  if (!hasGoogleTaskId) {
    await knex.schema.alterTable('tasks', (table) => {
      table.string('google_task_id', 255).nullable();
    });
  }

  const hasGoogleEventId = await knex.schema.hasColumn('tasks', 'google_event_id');
  if (!hasGoogleEventId) {
    await knex.schema.alterTable('tasks', (table) => {
      table.string('google_event_id', 255).nullable();
    });
  }

  // Optional index for faster queries
  await knex.schema.raw(`IF NOT EXISTS(SELECT name FROM sys.indexes WHERE name = 'IX_tasks_synced_to_google')
    CREATE INDEX IX_tasks_synced_to_google ON tasks(synced_to_google)`);
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function(knex) {
  // Cautious rollback: drop index and columns if they exist
  await knex.schema.raw(`IF EXISTS(SELECT name FROM sys.indexes WHERE name = 'IX_tasks_synced_to_google')
    DROP INDEX IX_tasks_synced_to_google ON tasks`);

  const hasGoogleEventId = await knex.schema.hasColumn('tasks', 'google_event_id');
  if (hasGoogleEventId) {
    await knex.schema.alterTable('tasks', (table) => {
      table.dropColumn('google_event_id');
    });
  }

  const hasGoogleTaskId = await knex.schema.hasColumn('tasks', 'google_task_id');
  if (hasGoogleTaskId) {
    await knex.schema.alterTable('tasks', (table) => {
      table.dropColumn('google_task_id');
    });
  }

  const hasSynced = await knex.schema.hasColumn('tasks', 'synced_to_google');
  if (hasSynced) {
    await knex.schema.alterTable('tasks', (table) => {
      table.dropColumn('synced_to_google');
    });
  }
};
