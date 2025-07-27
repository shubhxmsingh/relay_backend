const { poolPromise, sql } = require('./db');
async function test() {
  try {
    const pool = await poolPromise;
    const result = await pool.request().query('SELECT TOP 1 * FROM dbo.Users');
  } catch (err) {
  }
}
test();