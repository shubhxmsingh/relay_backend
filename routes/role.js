const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const {
  assignRole,
  listRoles,
  getUserRoles,
} = require("../controllers/roleController");

// Require authentication for all role operations
router.use(auth);

// Assign or update roles for a user
router.post("/", assignRole);

// List all roles
router.get("/", listRoles);

// Get roles for a specific user
router.get("/:userId", getUserRoles);

module.exports = router;
