const { Department: SDepartment } = require('../sequelize-models');
const sequelize = require('../config/sequelize');

// Retail company departments for VMart
const departments = [
  { name: 'Information Technology' },
  { name: 'Accounts' },
  { name: 'Finance' },
  { name: 'Human Resources' },
  { name: 'Operations' },
  { name: 'Marketing' },
  { name: 'Sales' },
  { name: 'Customer Service' },
  { name: 'Logistics & Supply Chain' },
  { name: 'Procurement' },
  { name: 'Legal & Compliance' },
  { name: 'Quality Assurance' },
  { name: 'Security' },
  { name: 'Maintenance' },
  { name: 'Warehouse Management' },
  { name: 'Retail Operations' },
  { name: 'Merchandising' },
  { name: 'Inventory Management' },
  { name: 'Store Management' },
  { name: 'Corporate Affairs' }
];

async function seedDepartments() {
  try {
    console.log('🌱 Starting department seeding...');
    
    // Connect to database
    await sequelize.authenticate();
    console.log('✅ Database connected successfully');
    
    // Clear existing departments (optional - remove if you want to keep existing data)
    console.log('🗑️  Clearing existing departments...');
    await SDepartment.destroy({ where: {} });
    
    // Insert new departments
    console.log('📝 Inserting departments...');
    for (const dept of departments) {
      const createdDept = await SDepartment.create({
        name: dept.name
      });
      console.log(`   ✓ Created: ${createdDept.name} (${createdDept.id})`);
    }
    
    console.log(`🎉 Successfully seeded ${departments.length} departments!`);
    
    // Display all departments
    console.log('\n📋 All Departments:');
    const allDepts = await SDepartment.findAll({
      order: [['name', 'ASC']]
    });
    
    allDepts.forEach((dept, index) => {
      console.log(`${index + 1}. ${dept.name} (ID: ${dept.id})`);
    });
    
  } catch (error) {
    console.error('❌ Error seeding departments:', error);
  } finally {
    await sequelize.close();
    console.log('🔌 Database connection closed');
  }
}

// Run the seeding
if (require.main === module) {
  seedDepartments();
}

module.exports = { seedDepartments, departments };
