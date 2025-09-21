/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function(knex) {
  // Create projects table if it doesn't exist
  const hasProjectsTable = await knex.schema.hasTable('projects');
  if (!hasProjectsTable) {
    await knex.schema.createTable('projects', (table) => {
      table.increments('id').primary();
      table.string('name', 255).notNullable();
      table.string('type', 100).notNullable();
      table.integer('department_id').nullable();
      table.text('description').nullable();
      table.integer('created_by').notNullable();
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('updated_at').defaultTo(knex.fn.now());
      
      // Foreign key constraints
      table.foreign('department_id').references('id').inTable('departments').onDelete('SET NULL');
      table.foreign('created_by').references('id').inTable('Users').onDelete('CASCADE');
      
      // Indexes for better performance
      table.index('created_by');
      table.index('department_id');
      table.index('created_at');
    });
  }
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function(knex) {
  const hasProjectsTable = await knex.schema.hasTable('projects');
  if (hasProjectsTable) {
    await knex.schema.dropTable('projects');
  }
};

