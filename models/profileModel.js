const { poolPromise } = require('../db');

const Profile = {
    async findByEmpCode(EmpCode) {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('EmpCode', EmpCode)
            .query('SELECT * FROM UserProfileDetails WHERE EmpCode = @EmpCode');
        return result.recordset[0];
    },

    async save(profileData) {
        const { EmpCode, ...fields } = profileData;
        const pool = await poolPromise;
        const existingProfile = await this.findByEmpCode(EmpCode);

        if (existingProfile) {
            // Update
            await pool.request()
                .input('EmpCode', EmpCode)
                .input('dob', fields.dob || null)
                .input('gender', fields.gender || null)
                .input('joiningDate', fields.joiningDate || null)
                .input('manager', fields.manager || null)
                .input('workEmail', fields.workEmail || null)
                .input('altContact', fields.altContact || null)
                .input('address', fields.address || null)
                .input('linkedin', fields.linkedin || null)
                .input('status', fields.status || null)
                .input('skills', fields.skills || null)
                .query(`UPDATE UserProfileDetails SET
          dob=@dob, gender=@gender, joiningDate=@joiningDate, manager=@manager,
          workEmail=@workEmail, altContact=@altContact, address=@address,
          linkedin=@linkedin, status=@status, skills=@skills
          WHERE EmpCode=@EmpCode`);
        } else {
            // Insert
            await pool.request()
                .input('EmpCode', EmpCode)
                .input('dob', fields.dob || null)
                .input('gender', fields.gender || null)
                .input('joiningDate', fields.joiningDate || null)
                .input('manager', fields.manager || null)
                .input('workEmail', fields.workEmail || null)
                .input('altContact', fields.altContact || null)
                .input('address', fields.address || null)
                .input('linkedin', fields.linkedin || null)
                .input('status', fields.status || null)
                .input('skills', fields.skills || null)
                .query(`INSERT INTO UserProfileDetails
          (EmpCode, dob, gender, joiningDate, manager, workEmail, altContact, address, linkedin, status, skills)
          VALUES (@EmpCode, @dob, @gender, @joiningDate, @manager, @workEmail, @altContact, @address, @linkedin, @status, @skills)`);
        }
        return this.findByEmpCode(EmpCode);
    }
};

module.exports = Profile; 