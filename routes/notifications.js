const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const ctrl = require('../controllers/notificationController');

router.use(auth);

router.get('/', ctrl.list);
router.post('/', ctrl.create);
router.post('/mark-all-read', ctrl.markAllRead);
router.post('/:id/read', ctrl.markRead);
router.delete('/:id', ctrl.remove);
router.delete('/', ctrl.clear);

module.exports = router;


