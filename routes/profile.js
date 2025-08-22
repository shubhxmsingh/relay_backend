const express = require('express');
const router = express.Router();
const profileController = require('../controllers/profileController');
const auth = require('../middleware/auth');

// Profile routes require authentication
router.use(auth);

router.get('/details/:EmpCode', profileController.getProfileDetails);
router.post('/save-details', profileController.saveProfileDetails);

module.exports = router;
