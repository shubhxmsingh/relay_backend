const sql = require("mssql");
require("dotenv").config();

const config = {
  user: process.env.DB_USER || 'sa',
  password: process.env.DB_PASSWORD || 'YourPassword123',
  server: process.env.DB_SERVER || 'localhost',
  database: process.env.DB_DATABASE || 'VmartTaskboard',
  port: parseInt(process.env.DB_PORT, 10) || 1433,
  options: {
    encrypt: true,
    trustServerCertificate: true,
    enableArithAbort: true,
    connectionTimeout: 30000,
    requestTimeout: 30000,
  },
};

const poolPromise = new sql.ConnectionPool(config)
  .connect()
  .then((pool) => {
    if (process.env.NODE_ENV !== "production") {
      console.log("Connected to MSSQL");
    }
    return pool;
  })
  .catch((err) => {
    console.error("Database connection failed:", err.message);
    console.error("Please check your database configuration in .env file");
    console.error("Make sure SQL Server is running and accessible");
    process.exit(1);
  });

module.exports = {
  sql,
  poolPromise,
};
