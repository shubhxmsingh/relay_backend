const fs = require("fs");
const path = require("path");
const { Department, Designation, User, Permission, Role } = require("../models");
const {} = require("./models"); // adjust path to your Sequelize models

async function seedEmployees() {
  try {
    const filePath = path.join(__dirname, "employees.csv");
    const csvData = fs.readFileSync(filePath, "utf8");

    const lines = csvData.split("\n").filter(Boolean); // remove empty lines
    const headers = lines[0].split(",").map(h => h.trim());

    const employees = lines.slice(1).map(line => {
      const values = line.split(",").map(v => v.trim());
      const row = {};
      headers.forEach((header, idx) => {
        row[header] = values[idx];
      });
      return row;
    });

    console.log(`Loaded ${employees.length} employees`);

    // STEP 2: Insert Departments & Designations
    const departmentCache = {};
    const designationCache = {};

    for (const emp of employees) {
      // Department
      if (!departmentCache[emp.Department]) {
        const [dept] = await Department.findOrCreate({
          where: { name: emp.Department },
          defaults: { description: `${emp.Department} department` },
        });
        departmentCache[emp.Department] = dept.id;
      }

      // Designation
      if (!designationCache[emp.Designation]) {
        const [desig] = await Designation.findOrCreate({
          where: { name: emp.Designation },
          defaults: {
            abbreviation: emp.Designation.slice(0, 5).toUpperCase(),
            description: emp.Designation,
          },
        });
        designationCache[emp.Designation] = desig.id;
      }
    }

    // STEP 3: Insert Users (without managers)
    const userCache = {};
    for (const emp of employees) {
      const [user] = await User.findOrCreate({
        where: { employee_code: emp["Employee Code"].toString() },
        defaults: {
          employee_code: emp["Employee Code"].toString(),
          first_name: emp["Employee Name"].split(" ")[0],
          last_name: emp["Employee Name"].split(" ").slice(1).join(" ") || null,
          email: `${emp["Employee Name"].replace(/\s+/g, ".").toLowerCase()}@example.com`,
          location: emp.Location,
          department_id: departmentCache[emp.Department],
          designation_id: designationCache[emp.Designation],
        },
      });
      userCache[emp["Employee Code"].toString()] = user.id;
    }

    // STEP 4: Update L1 & L2 managers
    for (const emp of employees) {
      const userId = userCache[emp["Employee Code"].toString()];
      const l1Id = userCache[emp["L1 Manager Code"]?.toString()];
      const l2Id = userCache[emp["L2 Manager Code"]?.toString()];

      await User.update(
        { l1_manager_id: l1Id || null, l2_manager_id: l2Id || null },
        { where: { id: userId } }
      );
    }

    // STEP 5: Assign Roles + Permissions
    const taskAllPermission = await Permission.findOne({
      where: { name: "task:all" },
    });

    for (const emp of employees) {
      const managerId = userCache[emp["L1 Manager Code"]?.toString()];
      const userId = userCache[emp["Employee Code"].toString()];

      if (managerId && userId) {
        await Role.findOrCreate({
          where: {
            name: `Manager-${emp["L1 Manager Code"]}-over-${emp["Employee Code"]}`,
          },
          defaults: {
            permission_id: taskAllPermission.id,
            assigned_user_id: managerId, // manager
            managed_user_id: userId, // subordinate
          },
        });
      }
    }

    console.log("✅ Employees seeded successfully!");
    process.exit(0);
  } catch (err) {
    console.error("❌ Error seeding employees:", err);
    process.exit(1);
  }
}

seedEmployees();
