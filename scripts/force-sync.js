require('dotenv').config();
const { assertConnection, syncSchema } = require('../db');

(async () => {
  try {
    console.warn('WARNING: force sync will DROP and RECREATE tables to match Sequelize models.');
    await assertConnection();
    await syncSchema({ alter: true });
    console.log('Force sync complete.');
  } catch (e) {
    console.error('Force sync failed:', e?.message || e);
    process.exit(1);
  }
  process.exit(0);
})();



