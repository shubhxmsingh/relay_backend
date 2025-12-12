const BOOLEAN_TRUE = new Set(["1", "true", "yes", "y", "on"]);
const BOOLEAN_FALSE = new Set(["0", "false", "no", "n", "off"]);

function readBooleanEnv(name) {
  const value = process.env[name];
  if (value === undefined) {
    return undefined;
  }

  const normalized = String(value).trim().toLowerCase();
  if (BOOLEAN_TRUE.has(normalized)) {
    return true;
  }
  if (BOOLEAN_FALSE.has(normalized)) {
    return false;
  }

  return undefined;
}

function resolveSyncOptions() {
  const force = readBooleanEnv("DB_SYNC_FORCE") === true;
  const alterOverride = readBooleanEnv("DB_SYNC_ALTER");
  const alterDefaultSetting = readBooleanEnv("DB_SYNC_ALTER_DEFAULT");
  const alterDefault = alterDefaultSetting !== undefined ? alterDefaultSetting : false;

  const alter = force ? false : alterOverride !== undefined ? alterOverride : alterDefault;

  return {
    force,
    alter,
    logging: false,
  };
}

module.exports = {
  resolveSyncOptions,
};
