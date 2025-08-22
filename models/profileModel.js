const { poolPromise } = require('../db');

const Profile = {
    async findByUserId(userId) {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('userId', userId)
            .query('SELECT * FROM UserProfileDetails WHERE EmpCode = @userId');
        return result.recordset[0];
    },

    async save(userId, fields) {
        const pool = await poolPromise;
        const existingProfile = await this.findByUserId(userId);

        if (existingProfile) {
            // Update
            await pool.request()
                .input('userId', userId)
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
          WHERE EmpCode=@userId`);
        } else {
            // Insert
            await pool.request()
                .input('userId', userId)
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
          VALUES (@userId, @dob, @gender, @joiningDate, @manager, @workEmail, @altContact, @address, @linkedin, @status, @skills)`);
        }
        return this.findByUserId(userId);
    }
};

module.exports = Profile; 