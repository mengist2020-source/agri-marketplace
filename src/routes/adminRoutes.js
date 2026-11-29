const express = require('express');
const router = express.Router();
const { getPendingItems, approveItem } = require('../controllers/adminController');
const { verifyToken, isAdmin } = require('../middleware/auth');

router.get('/pending-items', verifyToken, isAdmin, getPendingItems);
router.post('/approve-item/:id', verifyToken, isAdmin, approveItem);

module.exports = router;
