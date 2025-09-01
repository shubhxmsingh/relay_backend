const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { listGroups, createGroup, updateGroup, deleteGroup, getGroupById } = require('../controllers/groupController');

router.use(auth);

router.get('/', listGroups);
router.get('/:id', getGroupById);
router.post('/', createGroup);
router.put('/:id', updateGroup);
router.delete('/:id', deleteGroup);

module.exports = router;


