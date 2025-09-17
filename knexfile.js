require('dotenv').config();

module.exports = {
  development: {
    client: 'mssql',
    connection: {
      server: process.env.DB_SERVER || 'localhost',
      user: process.env.DB_USER || 'sa',
      password: process.env.DB_PASSWORD || 'yourStrong(!)Password',
      database: process.env.DB_DATABASE || 'TASKBOARD',
      options: {
        encrypt: false,
        trustServerCertificate: true,
      },
      port: parseInt(process.env.DB_PORT || '1433', 10),
    },
    migrations: {
      tableName: 'knex_migrations',
      directory: './migrations'
    },
    pool: { min: 0, max: 10 }
  },
  production: {
    client: 'mssql',
    connection: {
      server: process.env.DB_SERVER,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_DATABASE,
      options: {
        encrypt: true,
        trustServerCertificate: true,
      },
      port: parseInt(process.env.DB_PORT || '1433', 10),
    },
    migrations: {
      tableName: 'knex_migrations',
      directory: './migrations'
    },
    pool: { min: 0, max: 10 }
  }
};

// Update with your config settings.

/**
 * @type { Object.<string, import("knex").Knex.Config> }
 */
require('dotenv').config();

module.exports = {
  development: {
    client: 'mssql',
    connection: {
      server: process.env.DB_SERVER || 'localhost',
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_DATABASE,
      options: {
        encrypt: true,
        trustServerCertificate: true
      }
    },
    pool: { min: 0, max: 10 },
    migrations: {
      tableName: 'knex_migrations',
      directory: './migrations'
    },
    seeds: {
      directory: './seeds'
    }
  }
};
