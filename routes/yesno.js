const express = require('express');
const router = express.Router();
const yesnoController = require('../controllers/yesnoController');
const auth = require('../middleware/auth');
const multer = require('multer');

// Configure multer for file uploads
const upload = multer({ storage: multer.memoryStorage() });

// Get all Yes/No items
router.get('/list', auth, yesnoController.list);

// Create a new Yes/No item
router.post('/create', auth, yesnoController.create);

// Get a specific Yes/No item
router.get('/:id', auth, yesnoController.getById);

// Update a Yes/No item (generic update)
router.put('/:id', auth, yesnoController.update);

// Save planning stage (set planned times)
router.post('/:id/save-planning', auth, yesnoController.savePlanning);

// Save execution stage (set actual times and mark yes/no)
router.post('/:id/save-execution', auth, yesnoController.saveExecution);

// Delete a Yes/No item
router.delete('/:id', auth, yesnoController.delete);

// Bulk upload Yes/No items
router.post('/bulk/upload', auth, upload.single('file'), yesnoController.bulkUpload);

// Download sample Excel template
router.get('/bulk/download-sample', yesnoController.downloadSampleSheet);

// Export all Yes/No items to Excel
router.get('/export/data', auth, yesnoController.exportData);

module.exports = router;
