const express = require("express");
const router = express.Router();
const upload = require("../utils/upload");
const taskController = require("../controllers/taskController");
const { taskPermission } = require("../middleware/authorization");
const auth = require("../middleware/auth");

// Protect all task routes - user must be authenticated
router.use(auth);


// Specific routes first
router.post(
  "/createTask",
  // taskPermission("create"),
  upload.single("file"),
  taskController.createTask
);

router.post(
  "/bulkUpload",
  taskPermission("create"),
  upload.single("file"),
  taskController.bulkUploadTasks
);
router.post("/sync-all-tasks", taskController.syncAllUserTasks);
router.get("/user/:userId", taskController.displayData);
router.get("/myTask/:userId", taskController.displayMyTask);
// Get tasks of your subordinates
router.get("/subordinates", taskController.displaySubordinateTasks);
router.post("/sync-to-google/:taskId", taskController.syncTaskToGoogle);

// Generic task routes last (to avoid conflicts)
// View a single task
router.get("/:taskId", taskPermission("view"), taskController.getTaskById);
// Edit a task
router.put("/:taskId", taskPermission("edit"), taskController.updateTask);
// Delete a task
router.delete("/:taskId", taskPermission("delete"), taskController.deleteTask);

module.exports = router;
