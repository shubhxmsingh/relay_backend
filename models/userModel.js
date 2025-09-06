// User, Department, and PasswordResetToken data access using mssql
const sql = require('mssql');
const bcrypt = require('bcryptjs');
const { poolPromise } = require('../db');

const User = {
    
    // Return a lightweight list of employees for UI selectors
    async getAllEmp(){
        const pool = await poolPromise;
        const result=await pool.request()
            .query('SELECT id, FirstName, LastName, email, department_id FROM Users')
            return result.recordset;
    },

    // Resolve an employee by full name (FirstName LastName)
    async findByName(name) {
        const pool = await poolPromise;
        const nameParts = name.trim().split(' ');
        const firstName = nameParts[0] || '';
        const lastName = nameParts.slice(1).join(' ') || '';
        
        const result = await pool.request()
            .input('firstName', sql.NVarChar, firstName)
            .input('lastName', sql.NVarChar, lastName)
            .query(`
                SELECT * FROM Users 
                WHERE FirstName = @firstName AND LastName = @lastName
                OR FirstName + ' ' + LastName = @firstName + ' ' + @lastName
            `);
        return result.recordset[0];
    },

    // Find a user by email
    async findByEmail(email) {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('email', sql.NVarChar, email)
            .query('SELECT * FROM Users WHERE email = @email');
        return result.recordset[0];
    },

    // Find a user by company EmpCode
    async findByEmpCode(EmpCode) {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('EmpCode', sql.NVarChar, EmpCode)
            .query('SELECT * FROM Users WHERE EmpCode = @EmpCode');
        return result.recordset[0];
    },

    // Find a user by numeric ID
    async findById(id) {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('id', sql.Int, id)
            .query('SELECT * FROM Users WHERE id = @id');
        return result.recordset[0];
    },

    // Self-registration create (Google callback may use this)
    async create(userData) {
        const { FirstName, LastName, email, password, department_id } = userData;
        const hashedPassword = await bcrypt.hash(password, 10);
        const empCode = 'EMP' + Date.now();
        const pool = await poolPromise;
        await pool.request()
            .input('FirstName', sql.NVarChar, FirstName)
            .input('LastName', sql.NVarChar, LastName)
            .input('email', sql.NVarChar, email)
            .input('password_hash', sql.NVarChar, hashedPassword)
            .input('EmpCode', sql.NVarChar, empCode)
            .input('Role', sql.NVarChar, 'user')
            .input('Location', sql.NVarChar, '')
            .input('department_id', sql.Int, department_id || null)
            .input('ContactNo', sql.NVarChar, '')
            .query(`INSERT INTO Users 
              (FirstName, LastName, email, password_hash, EmpCode, Role, Location, department_id, ContactNo)
              VALUES 
              (@FirstName, @LastName, @email, @password_hash, @EmpCode, @Role, @Location, @department_id, @ContactNo)`);
    },

    // Admin-created user with explicit EmpCode and Role
    async createByAdmin(userData) {
        const { EmpCode, password, email, FirstName, LastName, Role, Location, department_id, ContactNo } = userData;
        const hashedPassword = await bcrypt.hash(password, 10);
        const pool = await poolPromise;
        await pool.request()
            .input('EmpCode', sql.NVarChar, EmpCode)
            .input('password_hash', sql.NVarChar, hashedPassword)
            .input('email', sql.NVarChar, email)
            .input('FirstName', sql.NVarChar, FirstName)
            .input('LastName', sql.NVarChar, LastName)
            .input('Role', sql.NVarChar, Role)
            .input('Location', sql.NVarChar, Location)
            .input('department_id', sql.Int, department_id)
            .input('ContactNo', sql.NVarChar, ContactNo)
            .query(`INSERT INTO Users 
              (EmpCode, password_hash, email, FirstName, LastName, Role, Location, department_id, ContactNo) 
              VALUES 
              (@EmpCode, @password_hash, @email, @FirstName, @LastName, @Role, @Location, @department_id, @ContactNo)`);
    },

    // Update password hash for a user
    async updatePassword(userId, newPassword) {
        const newHashed = await bcrypt.hash(newPassword, 10);
        const pool = await poolPromise;
        await pool.request()
            .input('password_hash', sql.NVarChar, newHashed)
            .input('id', sql.Int, userId)
            .query('UPDATE Users SET password_hash = @password_hash WHERE id = @id');
    },

    // Google OAuth methods
    // Store Google OAuth tokens for a user
    async updateGoogleTokens(userId, accessToken, refreshToken, expiresAt) {
        const pool = await poolPromise;
        await pool.request()
            .input('google_access_token', sql.NVarChar, accessToken || null)
            .input('google_refresh_token', sql.NVarChar, refreshToken || null)
            .input('google_token_expires_at', sql.DateTime, expiresAt || null)
            .input('id', sql.Int, userId)
            .query(`UPDATE Users SET 
              google_access_token = @google_access_token, 
              google_refresh_token = @google_refresh_token, 
              google_token_expires_at = @google_token_expires_at 
              WHERE id = @id`);
    },

    // Retrieve Google tokens and expiry for API calls
    async getGoogleTokens(userId) {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('id', sql.Int, userId)
            .query('SELECT google_access_token, google_refresh_token, google_token_expires_at FROM Users WHERE id = @id');
        return result.recordset[0];
    },

    // Quick check if user has a non-expired Google access token
    async hasValidGoogleToken(userId) {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('id', sql.Int, userId)
            .query(`SELECT google_access_token, google_token_expires_at 
                    FROM Users 
                    WHERE id = @id 
                    AND google_access_token IS NOT NULL 
                    AND (google_token_expires_at IS NULL OR google_token_expires_at > GETDATE())`);
        return result.recordset[0];
    },

};

const Department = {
    async getAll() {
        const pool = await poolPromise;
        const result = await pool.request().query('SELECT id, name FROM Departments');
        return result.recordset;
    },

    async getById(id) {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('id', sql.Int, id)
            .query('SELECT id, name FROM Departments WHERE id = @id');
        return result.recordset[0];
    },

    async findByName(name) {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('name', sql.NVarChar, name)
            .query('SELECT id, name FROM Departments WHERE name = @name');
        return result.recordset[0];
    }
};

const PasswordResetToken = {
    async create(userId, email, otp) {
        const pool = await poolPromise;
        await pool.request()
            .input('user_id', sql.Int, userId)
            .input('email', sql.NVarChar, email)
            .input('otp', sql.NVarChar, otp)
            .query(`
              INSERT INTO dbo.PasswordResetTokens (user_id, email, otp, expires_at)
              VALUES (@user_id, @email, @otp, DATEADD(MINUTE, 10, GETDATE()))
            `);
    },

    async findValidToken(email, otp) {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('email', sql.NVarChar, email)
            .input('otp', sql.NVarChar, otp)
            .query(`
              SELECT * FROM dbo.PasswordResetTokens
              WHERE LOWER(LTRIM(RTRIM(email))) = LOWER(LTRIM(RTRIM(@email)))
                AND LTRIM(RTRIM(otp)) = LTRIM(RTRIM(@otp))
                AND used = 0
                AND expires_at > GETDATE()
            `);
        return result.recordset[0];
    },

    async markAsUsed(id) {
        const pool = await poolPromise;
        await pool.request()
            .input('id', sql.Int, id)
            .query('UPDATE dbo.PasswordResetTokens SET used = 1 WHERE id = @id');
    }
};


// --- Groups data access ---
const Groups = {
    async list() {
        const pool = await poolPromise;
        const groups = await pool.request().query(`
            SELECT g.id, g.name, g.description, g.created_by, g.created_at, g.updated_at,
                   g.notification_preferences
            FROM groups g
            ORDER BY g.id DESC
        `);
        const members = await pool.request().query(`
            SELECT gm.group_id, u.id as user_id, u.FirstName, u.LastName, u.email
            FROM group_members gm
            INNER JOIN Users u ON u.id = gm.user_id
        `);
        const byGroup = {};
        for (const m of members.recordset) {
            if (!byGroup[m.group_id]) byGroup[m.group_id] = [];
            byGroup[m.group_id].push({ id: m.user_id, FirstName: m.FirstName, LastName: m.LastName, email: m.email });
        }
        return groups.recordset.map(g => ({ ...g, members: byGroup[g.id] || [] }));
    },
    async getById(groupId) {
        const pool = await poolPromise;
        const group = await pool.request()
            .input('gid', sql.Int, groupId)
            .query(`
                SELECT g.id, g.name, g.description, g.created_by, g.created_at, g.updated_at,
                       g.notification_preferences
                FROM groups g
                WHERE g.id = @gid
            `);
        
        if (group.recordset.length === 0) return null;
        
        const groupData = group.recordset[0];
        const members = await pool.request()
            .input('gid', sql.Int, groupId)
            .query(`
                SELECT u.id, u.FirstName, u.LastName, u.email
                FROM group_members gm
                INNER JOIN Users u ON u.id = gm.user_id
                WHERE gm.group_id = @gid
            `);
        
        return { ...groupData, members: members.recordset };
    },
    async create({ name, description, created_by, memberIds, notificationPreferences, inviteEmails }) {
        const pool = await poolPromise;
        const t = new sql.Transaction(await pool);
        await t.begin();
        try {
            const req = new sql.Request(t);
            const ins = await req
                .input('name', sql.NVarChar, name)
                .input('description', sql.NVarChar, description || null)
                .input('created_by', sql.Int, created_by)
                .input('notification_preferences', sql.NVarChar, JSON.stringify(notificationPreferences || { email: true, push: false, sms: false }))
                .query(`INSERT INTO groups(name, description, created_by, notification_preferences) 
                        OUTPUT INSERTED.id 
                        VALUES (@name, @description, @created_by, @notification_preferences)`);
            const groupId = ins.recordset[0].id;
            if (Array.isArray(memberIds)) {
                for (const uid of memberIds) {
                    await new sql.Request(t)
                        .input('gid', sql.Int, groupId)
                        .input('uid', sql.Int, parseInt(uid,10))
                        .query(`INSERT INTO group_members(group_id, user_id) VALUES (@gid, @uid)`);
                }
            }
            await t.commit();
            return groupId;
        } catch (e) {
            try { await t.rollback(); } catch {}
            throw e;
        }
    },
    async update(groupId, { name, description, memberIds, notificationPreferences, inviteEmails }) {
        const pool = await poolPromise;
        const t = new sql.Transaction(await pool);
        await t.begin();
        try {
            if (name !== undefined || description !== undefined || notificationPreferences !== undefined) {
                await new sql.Request(t)
                    .input('gid', sql.Int, groupId)
                    .input('name', sql.NVarChar, name)
                    .input('description', sql.NVarChar, description)
                    .input('notification_preferences', sql.NVarChar, notificationPreferences ? JSON.stringify(notificationPreferences) : null)
                    .query(`UPDATE groups 
                            SET name = ISNULL(@name, name), 
                                description = @description, 
                                notification_preferences = @notification_preferences,
                                updated_at = SYSDATETIME() 
                            WHERE id = @gid`);
            }
            if (Array.isArray(memberIds)) {
                await new sql.Request(t)
                    .input('gid', sql.Int, groupId)
                    .query(`DELETE FROM group_members WHERE group_id = @gid`);
                for (const uid of memberIds) {
                    await new sql.Request(t)
                        .input('gid', sql.Int, groupId)
                        .input('uid', sql.Int, parseInt(uid,10))
                        .query(`INSERT INTO group_members(group_id, user_id) VALUES (@gid, @uid)`);
                }
            }
            await t.commit();
        } catch (e) {
            try { await t.rollback(); } catch {}
            throw e;
        }
    },
    async remove(groupId) {
        const pool = await poolPromise;
        await pool.request().input('gid', sql.Int, groupId).query(`DELETE FROM groups WHERE id = @gid`);
    }
};

module.exports = { User, Department, PasswordResetToken, Groups }; 