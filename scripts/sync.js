const sequelize = require('../config/sequelize');

async function syncSchema() {
  try {
    console.log('🔄 Starting schema synchronization...');
    
    // Test connection
    await sequelize.authenticate();
    console.log('✅ Database connected successfully');
    
    // Sync schema (alter mode - non-destructive)
    await sequelize.sync({ alter: true });
    console.log('✅ Schema synchronized successfully');
    
    console.log('🎉 Database schema is up to date!');
    
  } catch (error) {
    console.error('❌ Error syncing schema:', error);
    process.exit(1);
  } finally {
    await sequelize.close();
    console.log('🔌 Database connection closed');
  }
}

// Run the sync
if (require.main === module) {
  syncSchema();
}

module.exports = { syncSchema };