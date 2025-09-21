const express = require('express');
const router = express.Router();
const upload = require('../utils/upload');
const taskController = require('../controllers/taskController');
const auth = require('../middleware/auth');

// Protect all task routes - user must be authenticated
router.use(auth);

// Specific routes first
router.post('/createTask', upload.single('file'), taskController.createTask);
router.post('/bulkUpload', upload.single('file'), taskController.bulkUploadTasks);
router.post('/sync-all-tasks', taskController.syncAllUserTasks);
router.get('/user/:userId', taskController.displayData);
router.get('/myTask/:userId', taskController.displayMyTask);
router.post('/sync-to-google/:taskId', taskController.syncTaskToGoogle);

// Generic task routes last (to avoid conflicts)
router.get('/:taskId', taskController.getTaskById);
router.put('/:taskId', taskController.updateTask);
router.delete('/:taskId', taskController.deleteTask);

module.exports = router;