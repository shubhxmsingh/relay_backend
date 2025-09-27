const { Department: SDepartment, Designation: SDesignation } = require('../sequelize-models');
const sequelize = require('../config/sequelize');

// Import the data arrays
const { departments } = require('./seed-departments');
const { designations } = require('./seed-designations');

async function seedAll() {
  try {
    console.log('🚀 Starting complete database seeding...\n');
    
    // Connect to database once
    await sequelize.authenticate();
    console.log('✅ Database connected successfully\n');
    
    // Seed departments first
    console.log('='.repeat(50));
    console.log('📁 SEEDING DEPARTMENTS');
    console.log('='.repeat(50));
    
    console.log('🗑️  Clearing existing departments...');
    await SDepartment.destroy({ where: {} });
    
    console.log('📝 Inserting departments...');
    for (const dept of departments) {
      const createdDept = await SDepartment.create({
        name: dept.name
      });
      console.log(`   ✓ Created: ${createdDept.name} (${createdDept.id})`);
    }
    console.log(`🎉 Successfully seeded ${departments.length} departments!`);
    
    // Seed designations
    console.log('\n' + '='.repeat(50));
    console.log('👔 SEEDING DESIGNATIONS');
    console.log('='.repeat(50));
    
    console.log('🗑️  Clearing existing designations...');
    await SDesignation.destroy({ where: {} });
    
    console.log('📝 Inserting designations...');
    for (const desg of designations) {
      const createdDesg = await SDesignation.create({
        name: desg.name
      });
      console.log(`   ✓ Created: ${createdDesg.name} (${createdDesg.id})`);
    }
    console.log(`🎉 Successfully seeded ${designations.length} designations!`);
    
    console.log('\n' + '='.repeat(50));
    console.log('🎉 ALL SEEDING COMPLETED SUCCESSFULLY!');
    console.log('='.repeat(50));
    console.log('✅ Departments: 20 retail company departments');
    console.log('✅ Designations: 61 job roles across all departments');
    console.log('✅ Ready for production use!');
    
  } catch (error) {
    console.error('❌ Error during seeding:', error);
    process.exit(1);
  } finally {
    await sequelize.close();
    console.log('🔌 Database connection closed');
  }
}

// Run the complete seeding
if (require.main === module) {
  seedAll();
}

module.exports = { seedAll };
