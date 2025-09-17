/**
 * Creates dbo.notifications matching current production schema
 */

exports.up = async function (knex) {
  const has = await knex.schema.hasTable('notifications');
  if (!has) {
    await knex.schema.createTable('notifications', (table) => {
      table.increments('id').primary();
      table.integer('user_id').notNullable();
      table.string('type', 50).notNullable();
      table.string('title', 255).notNullable();
      table.text('message').nullable();
      table.string('priority', 20).notNullable().defaultTo('normal');
      table.integer('task_id').nullable();
      table.string('task_title', 255).nullable();
      table.text('metadata').nullable();
      table.boolean('is_read').notNullable().defaultTo(false);
      table.dateTime('created_at').notNullable().defaultTo(knex.fn.now());
      table.dateTime('updated_at').notNullable().defaultTo(knex.fn.now());
    });
  }

  // Indexes (guarded)
  const idx1 = await knex.schema.hasColumn('notifications', 'created_at');
  if (idx1) {
    try {
      await knex.raw(`IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='IX_notifications_user_created' AND object_id=OBJECT_ID('dbo.notifications')) CREATE INDEX IX_notifications_user_created ON dbo.notifications(user_id, created_at DESC);`);
    } catch (e) {}
  }
  try {
    await knex.raw(`IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='IX_notifications_user_unread' AND object_id=OBJECT_ID('dbo.notifications')) CREATE INDEX IX_notifications_user_unread ON dbo.notifications(user_id, is_read);`);
  } catch (e) {}
};

exports.down = async function (knex) {
  // Safe rollback: only drop if table was created by this migration (best-effort)
  // We won't drop in production unless explicitly desired
  // Comment out the next line if you prefer to keep the table
  // await knex.schema.dropTableIfExists('notifications');
};


