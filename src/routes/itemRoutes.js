const express = require('express');
const router = express.Router();
const { createItem, getApprovedItems, makeOffer } = require('../controllers/itemController');
const { verifyToken } = require('../middleware/auth');

router.post('/', verifyToken, createItem);
router.get('/', verifyToken, getApprovedItems);
router.post('/offer', verifyToken, makeOffer);

module.exports = router;
