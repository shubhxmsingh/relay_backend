require('dotenv').config();
const { sequelize } = require('../db');

(async () => {
  try {
    console.warn('DANGER: This will DROP ALL Sequelize-visible tables in the target DB and recreate them.');
    await sequelize.authenticate();
    const qi = sequelize.getQueryInterface();
    // Drop through query interface to bypass FK ordering
    // It internally disables constraints and drops in the right order per dialect
    await qi.dropAllTables();
    // Reload models and recreate
    require('../sequelize-models');
    await sequelize.sync({ force: true });
    console.log('Wipe and full force sync complete.');
  } catch (e) {
    console.error('Wipe/sync failed:', e?.message || e);
    process.exit(1);
  }
  process.exit(0);
})();



