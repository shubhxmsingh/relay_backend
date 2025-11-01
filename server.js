require("dotenv").config();

// Disable SSL certificate verification for self-signed certificates ONLY in development
// In production (company server), proper SSL certificates should be used
if (process.env.NODE_ENV === "development") {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
  console.log("⚠️  Development Mode: SSL certificate verification disabled for self-signed certificates");
} else {
  // In production, ensure strict certificate verification
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "1";
  console.log("🔒 Production Mode: SSL certificate verification enabled");
}

const app = require("./app");
const sequelize = require("./config/sequelize");
require("./models"); // ensure all models are registered before syncing

// Attempt to connect to the database with retries so transient issues do not crash the server.
async function connectDatabaseWithRetry(maxRetries, initialDelayMs) {
  let attempt = 0;
  let delay = initialDelayMs;

  const syncForce = String(process.env.DB_SYNC_FORCE || "").toLowerCase() === "true";
  const syncAlterEnv = process.env.DB_SYNC_ALTER;
  const syncAlterDefault = false; // default: create missing tables, but do not auto-alter schema
  const syncAlter = syncForce
    ? false
    : syncAlterEnv === undefined
    ? syncAlterDefault
    : String(syncAlterEnv).toLowerCase() === "true";

  const syncOptions = {
    force: syncForce,
    alter: syncAlter,
    logging: false,
  };

  while (attempt <= maxRetries) {
    try {
      await sequelize.authenticate();
      await sequelize.sync(syncOptions);
      console.log("DB connected successfully");
      return true;
    } catch (error) {
      attempt += 1;
      const finalAttempt = attempt > maxRetries;
      console.log(`DB connection attempt ${attempt} failed: ${error.message}`);

      if (finalAttempt) {
        return false;
      }

      const jitter = 0.8 + Math.random() * 0.4;
      const waitFor = Math.round(delay * jitter);
      console.log(`Retrying DB connection in ${waitFor}ms...`);

      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => setTimeout(resolve, waitFor));
      delay *= 2;
    }
  }

  return false;
}

const server = app.listen(process.env.PORT, "0.0.0.0", async () => {
  const maxRetries = parseInt(process.env.DB_CONNECT_RETRIES || "3", 10);
  const initialDelayMs = parseInt(process.env.DB_CONNECT_DELAY_MS || "2000", 10);

  const connected = await connectDatabaseWithRetry(maxRetries, initialDelayMs);

  if (!connected) {
    console.log("⚠️ Database Connection Error: running in offline mode");
  }

  console.log("Your Server is listening on PORT : ", process.env.PORT);
});
