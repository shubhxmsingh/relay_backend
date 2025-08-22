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
    }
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


module.exports = { User, Department, PasswordResetToken }; 