const express = require('express');
const authController = require('../controllers/authController');
const auth = require('../middleware/auth');

module.exports = (poolPromise) => {
    const router = express.Router();

    // Middleware to pass poolPromise to controllers
    const withPool = (handler) => (req, res) => handler(req, res, poolPromise);

    router.get('/employees', withPool(authController.getEmployeeList));

    // --- Department Endpoints ---
    router.get('/departments', withPool(authController.getDepartments));
    router.get('/departments/:id', withPool(authController.getDepartmentById));

    // --- Create User (Admin) ---
    router.post('/create', withPool(authController.createUser));
    // --- Public Sign Up ---
    router.post('/register', withPool(authController.registerUser));

    // --- Login Route ---
    router.post('/login', withPool(authController.loginUser));
    // --- Logout Route --- (protected)
    router.post('/logout', auth, authController.logoutUser);
    // --- Me Route --- (protected)
    router.get('/me', auth, authController.me);

    // --- Change Password Route --- (protected)
    router.post('/change-password', auth, authController.changePassword);

    // --- Request OTP for password reset ---
    router.post('/request-reset', withPool(authController.requestPasswordReset));

    // --- Verify OTP and reset password ---
    router.post('/verify-reset', withPool(authController.verifyPasswordReset));

    // --- Google OAuth Routes ---
    router.get('/google/auth', authController.googleAuth);
    router.get('/google/callback', authController.googleCallback);
    router.post('/google/disconnect', authController.disconnectGoogle);
    router.get('/google/status/:userId', authController.getGoogleConnectionStatus);

    return router;
};