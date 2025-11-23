const express = require("express");
const router = express.Router();
const upload = require("../utils/upload");
const taskController = require("../controllers/taskController");
const { taskPermission } = require("../middleware/authorization");
const auth = require("../middleware/auth");

const multipartUpload = upload.fields([
  { name: "file", maxCount: 1 },
  { name: "statusAttachments", maxCount: 5 },
  { name: "taskAttachments", maxCount: 5 },
]);

const handleOptionalFileUpload = (req, res, next) => {
  if (typeof req.is === "function" && req.is("multipart/form-data")) {
    return multipartUpload(req, res, (err) => {
      if (err) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res
            .status(413)
            .json({ error: "File too large. Maximum size is 15 MB." });
        }
        return res
          .status(400)
          .json({ error: err.message || "File upload failed" });
      }

      if (req.files && Array.isArray(req.files.file) && req.files.file[0]) {
        req.file = req.files.file[0];
      }

      if (
        req.files &&
        Array.isArray(req.files.taskAttachments) &&
        req.files.taskAttachments.length > 0
      ) {
        req.taskAttachments = req.files.taskAttachments;
      }

      return next();
    });
  }
  return next();
};

// Protect all task routes - user must be authenticated
router.use(auth);

// Specific routes first
router.post(
  "/createTask",
  // taskPermission("create"),
  handleOptionalFileUpload,
  taskController.createTask
);

router.post(
  "/bulkUpload",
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
router.put(
  "/:taskId",
  taskPermission("edit"),
  handleOptionalFileUpload,
  taskController.updateTask
);
// Delete a task
router.delete("/:taskId", taskPermission("delete"), taskController.deleteTask);

module.exports = router;
