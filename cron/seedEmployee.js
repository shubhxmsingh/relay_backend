const fs = require("fs");
const path = require("path");
const csv = require("csv-parser"); // for reading CSV
const { Sequelize, Op } = require("sequelize");
const db = require("./models"); // adjust path to your Sequelize models

async function seedEmployees() {
  try {
    const employees = [];

    // STEP 1: Read CSV
    await new Promise((resolve, reject) => {
      fs.createReadStream(path.join(__dirname, "employees.csv"))
        .pipe(csv())
        .on("data", (row) => {
          employees.push(row);
        })
        .on("end", resolve)
        .on("error", reject);
    });

    console.log(`Loaded ${employees.length} employees`);

    // STEP 2: Insert Departments & Designations
    const departmentCache = {};
    const designationCache = {};

    for (const emp of employees) {
      // Department
      if (!departmentCache[emp.Department]) {
        const [dept] = await db.departments.findOrCreate({
          where: { name: emp.Department },
          defaults: { description: `${emp.Department} department` },
        });
        departmentCache[emp.Department] = dept.id;
      }

      // Designation
      if (!designationCache[emp.Designation]) {
        const [desig] = await db.designation.findOrCreate({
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
      const [user] = await db.users.findOrCreate({
        where: { employee_code: emp["Employee Code"].toString() },
        defaults: {
          employee_code: emp["Employee Code"].toString(),
          first_name: emp["Employee Name"].split(" ")[0],
          last_name: emp["Employee Name"].split(" ").slice(1).join(" ") || null,
          email: `${emp["Employee Name"]
            .replace(/\s+/g, ".")
            .toLowerCase()}@example.com`,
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

      await db.users.update(
        { l1_manager_id: l1Id || null, l2_manager_id: l2Id || null },
        { where: { id: userId } }
      );
    }

    // STEP 5: Assign Roles + Permissions
    const taskAllPermission = await db.permissions.findOne({
      where: { name: "task:all" },
    });

    for (const emp of employees) {
      const managerId = userCache[emp["L1 Manager Code"]?.toString()];
      const userId = userCache[emp["Employee Code"].toString()];

      if (managerId && userId) {
        await db.roles.findOrCreate({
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
