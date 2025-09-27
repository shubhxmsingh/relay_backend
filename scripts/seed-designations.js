const { Designation: SDesignation } = require('../sequelize-models');
const sequelize = require('../config/sequelize');

// Retail company designations for VMart
const designations = [
  // IT Department
  { name: 'IT Manager' },
  { name: 'Senior Developer' },
  { name: 'Developer' },
  { name: 'System Administrator' },
  { name: 'Database Administrator' },
  { name: 'Network Engineer' },
  { name: 'Cyber Security Analyst' },
  { name: 'Technical Support' },
  
  // Accounts & Finance
  { name: 'Chief Financial Officer' },
  { name: 'Finance Manager' },
  { name: 'Accounts Manager' },
  { name: 'Senior Accountant' },
  { name: 'Accountant' },
  { name: 'Auditor' },
  { name: 'Financial Analyst' },
  { name: 'Billing Clerk' },
  
  // HR Department
  { name: 'HR Manager' },
  { name: 'HR Executive' },
  { name: 'Recruiter' },
  { name: 'Payroll Specialist' },
  { name: 'Training Coordinator' },
  
  // Operations
  { name: 'Chief Operating Officer' },
  { name: 'Operations Manager' },
  { name: 'Operations Executive' },
  { name: 'Shift Supervisor' },
  { name: 'Operations Analyst' },
  
  // Marketing & Sales
  { name: 'Chief Marketing Officer' },
  { name: 'Marketing Manager' },
  { name: 'Sales Manager' },
  { name: 'Marketing Executive' },
  { name: 'Sales Executive' },
  { name: 'Digital Marketing Specialist' },
  { name: 'Content Creator' },
  
  // Customer Service
  { name: 'Customer Service Manager' },
  { name: 'Customer Service Executive' },
  { name: 'Call Center Agent' },
  { name: 'Customer Support Representative' },
  
  // Logistics & Supply Chain
  { name: 'Logistics Manager' },
  { name: 'Supply Chain Analyst' },
  { name: 'Warehouse Supervisor' },
  { name: 'Inventory Clerk' },
  { name: 'Forklift Operator' },
  
  // Retail Operations
  { name: 'Store Manager' },
  { name: 'Assistant Store Manager' },
  { name: 'Department Head' },
  { name: 'Sales Associate' },
  { name: 'Cashier' },
  { name: 'Stock Clerk' },
  { name: 'Visual Merchandiser' },
  
  // Management & Leadership
  { name: 'Chief Executive Officer' },
  { name: 'Director' },
  { name: 'General Manager' },
  { name: 'Senior Manager' },
  { name: 'Manager' },
  { name: 'Assistant Manager' },
  { name: 'Supervisor' },
  { name: 'Team Lead' },
  
  // Support Roles
  { name: 'Intern' },
  { name: 'Trainee' },
  { name: 'Contractor' },
  { name: 'Consultant' }
];

async function seedDesignations() {
  try {
    console.log('🌱 Starting designation seeding...');
    
    // Connect to database
    await sequelize.authenticate();
    console.log('✅ Database connected successfully');
    
    // Clear existing designations (optional - remove if you want to keep existing data)
    console.log('🗑️  Clearing existing designations...');
    await SDesignation.destroy({ where: {} });
    
    // Insert new designations
    console.log('📝 Inserting designations...');
    for (const desg of designations) {
      const createdDesg = await SDesignation.create({
        name: desg.name
      });
      console.log(`   ✓ Created: ${createdDesg.name} (${createdDesg.id})`);
    }
    
    console.log(`🎉 Successfully seeded ${designations.length} designations!`);
    
    // Display all designations grouped by department
    console.log('\n📋 All Designations by Department:');
    const allDesgs = await SDesignation.findAll({
      order: [['name', 'ASC']]
    });
    
    const groupedDesgs = {
      'IT Department': allDesgs.filter(d => d.name.toLowerCase().includes('developer') || d.name.toLowerCase().includes('admin') || d.name.toLowerCase().includes('tech') || d.name.toLowerCase().includes('it manager')),
      'Finance & Accounts': allDesgs.filter(d => d.name.toLowerCase().includes('cfo') || d.name.toLowerCase().includes('finance') || d.name.toLowerCase().includes('account') || d.name.toLowerCase().includes('auditor')),
      'HR Department': allDesgs.filter(d => d.name.toLowerCase().includes('hr') || d.name.toLowerCase().includes('recruiter') || d.name.toLowerCase().includes('payroll')),
      'Operations': allDesgs.filter(d => d.name.toLowerCase().includes('coo') || d.name.toLowerCase().includes('operations') || d.name.toLowerCase().includes('shift')),
      'Marketing & Sales': allDesgs.filter(d => d.name.toLowerCase().includes('cmo') || d.name.toLowerCase().includes('marketing') || d.name.toLowerCase().includes('sales')),
      'Customer Service': allDesgs.filter(d => d.name.toLowerCase().includes('customer')),
      'Logistics & Supply': allDesgs.filter(d => d.name.toLowerCase().includes('logistics') || d.name.toLowerCase().includes('supply') || d.name.toLowerCase().includes('warehouse')),
      'Retail Operations': allDesgs.filter(d => d.name.toLowerCase().includes('store') || d.name.toLowerCase().includes('sales associate') || d.name.toLowerCase().includes('cashier')),
      'Management': allDesgs.filter(d => d.name.toLowerCase().includes('ceo') || d.name.toLowerCase().includes('director') || d.name.toLowerCase().includes('manager')),
      'Support Roles': allDesgs.filter(d => d.name.toLowerCase().includes('intern') || d.name.toLowerCase().includes('trainee') || d.name.toLowerCase().includes('contractor'))
    };
    
    Object.entries(groupedDesgs).forEach(([dept, desgs]) => {
      if (desgs.length > 0) {
        console.log(`\n${dept}:`);
        desgs.forEach((desg, index) => {
          console.log(`  ${index + 1}. ${desg.name}`);
        });
      }
    });
    
  } catch (error) {
    console.error('❌ Error seeding designations:', error);
  } finally {
    await sequelize.close();
    console.log('🔌 Database connection closed');
  }
}

// Run the seeding
if (require.main === module) {
  seedDesignations();
}

module.exports = { seedDesignations, designations };
