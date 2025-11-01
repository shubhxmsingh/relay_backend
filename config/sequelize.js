// Sequelize ORM setup for MSSQL (primary moving forward)
const { Sequelize } = require("sequelize");

// Only disable certificate verification in development
// Production servers should use proper SSL certificates
if (process.env.NODE_ENV === "development") {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
}

const rawServer = process.env.DB_SERVER || "localhost";
let host = rawServer;
let instanceName = process.env.DB_INSTANCE;

if (rawServer.includes("\\") || rawServer.includes("/")) {
  const parts = rawServer.split(/[\\/]/).filter(Boolean);
  if (parts.length > 0) {
    host = parts[0];
  }
  if (!instanceName && parts.length > 1) {
    [instanceName] = parts.slice(1, 2);
  }
}

const sequelize = new Sequelize(
  process.env.DB_DATABASE || "RelayTaskboard",
  process.env.DB_USER || "sa",
  process.env.DB_PASSWORD || "YourPassword123",
  {
    host,
    port: parseInt(process.env.DB_PORT || "1433", 10),
    dialect: "mssql",
    logging: false,
    dialectOptions: {
      options: {
        encrypt: true,
        trustServerCertificate: process.env.NODE_ENV === "development" ? true : false,
        TrustServerCertificate: process.env.NODE_ENV === "development" ? true : false,
        enableArithAbort: true,
        requestTimeout: 30000,
        connectionTimeout: 30000,
        useUTC: false,
        instanceName: instanceName || undefined,
        enableAnsiNull: true,
        enableAnsiWarnings: true,
        enableAnsiPadding: true,
        integratedSecurity: false,
      },
    },
    pool: { max: 10, min: 0, acquire: 30000, idle: 10000 },
  }
);
module.exports = sequelize;
