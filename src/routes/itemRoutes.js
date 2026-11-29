const express = require('express');
const router = express.Router();
const { createItem, getApprovedItems, makeOffer } = require('../controllers/itemController');
const { verifyToken } = require('../middleware/auth');

router.post('/', verifyToken, createItem); // Supplier posts item
router.get('/', verifyToken, getApprovedItems); // Buyer gets items
router.post('/offer', verifyToken, makeOffer); // Buyer makes offer

module.exports = router;
