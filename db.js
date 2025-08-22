const sql = require("mssql");
require("dotenv").config();

// MSSQL connection configuration
// In production, enable TLS with a trusted certificate.
const config = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server: process.env.DB_SERVER,
  database: process.env.DB_DATABASE,
  port: parseInt(process.env.DB_PORT, 10),
  options: {
    // For Azure/secured SQL, set encrypt: true
    encrypt: process.env.DB_ENCRYPT === "true",
    // Only use trustServerCertificate=true in development
    trustServerCertificate: process.env.DB_TRUST_SERVER_CERT === "true",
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
