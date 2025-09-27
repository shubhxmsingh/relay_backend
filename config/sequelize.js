require("dotenv").config();
// Sequelize ORM setup for MSSQL (primary moving forward)
const { Sequelize } = require('sequelize');
const sequelize = new Sequelize(
  process.env.DB_DATABASE || 'VmartTaskboard',
  process.env.DB_USER || 'sa',
  process.env.DB_PASSWORD || 'YourPassword123',
  {
    host: process.env.DB_SERVER || 'localhost',
    port: parseInt(process.env.DB_PORT || '1433', 10),
    dialect: 'mssql',
    logging: process.env.NODE_ENV === 'production' ? false : console.log,
    dialectOptions: {
      options: {
        encrypt: true,
        trustServerCertificate: true,
        enableArithAbort: true,
        requestTimeout: 30000,
        connectionTimeout: 30000,
        // Force IPv4 to avoid IPv6 resolution issues
        useUTC: false,
        instanceName: undefined,
        // Additional options to handle network issues
        enableAnsiNull: true,
        enableAnsiWarnings: true,
        enableAnsiPadding: true
      }
    },
    pool: { max: 10, min: 0, acquire: 30000, idle: 10000 }
  }
);
module.exports = sequelize;