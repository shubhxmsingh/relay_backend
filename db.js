const sql = require("mssql");
require("dotenv").config();

const config = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server: process.env.DB_SERVER,
  database: process.env.DB_DATABASE,
  port: parseInt(process.env.DB_PORT, 10),
  options: {
    encrypt: true,
    trustServerCertificate: true,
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
    throw err;
  });

module.exports = {
  sql,
  poolPromise,
};
