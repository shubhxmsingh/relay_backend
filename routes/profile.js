const express = require('express');
const router = express.Router();
const profileController = require('../controllers/profileController');

router.get('/details/:EmpCode', profileController.getProfileDetails);
router.post('/save-details', profileController.saveProfileDetails);

module.exports = router;
