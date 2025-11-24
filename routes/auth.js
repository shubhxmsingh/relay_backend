const express = require("express");
const authController = require("../controllers/authController");
const auth = require("../middleware/auth");

const router = express.Router();

router.get("/employees", authController.getEmployeeList);

// --- Department Endpoints ---
router.get("/departments", authController.getDepartments);
router.get("/departments/:id", authController.getDepartmentById);

// --- Designation Endpoints ---
router.get("/designations", authController.getDesignations);
router.get("/designations/:id", authController.getDesignationById);

// --- Create User (Admin) ---
router.post("/create", authController.createUser);
// --- Public Sign Up ---
router.post("/register", authController.registerUser);

// --- Login Route ---
router.post("/login", authController.loginUser);
// --- Logout Route --- (protected)
router.post("/logout", auth, authController.logout);
// --- Me Route --- (protected)
router.get("/me", auth, authController.me);

// --- Change Password Route --- (protected)
router.post("/change-password", auth, authController.changePassword);

// --- Request OTP for password reset ---
router.post("/request-reset", authController.requestPasswordReset);

// --- Verify OTP and reset password ---
router.post("/verify-reset", authController.verifyPasswordReset);

// --- Google OAuth Routes ---
router.get("/google/auth", authController.googleAuth);
router.get("/google/callback", authController.googleCallback);
router.post("/google/disconnect", authController.disconnectGoogle);
router.get("/google/status/:userId", authController.getGoogleConnectionStatus);

module.exports = router;
