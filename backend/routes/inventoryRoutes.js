const express = require('express');
const {
  getAllInventoryItems,
  createInventoryItem,
  adjustInventoryStock,
} = require('../controllers/inventoryController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * Medical Inventory & Field Bag Stock Routes
 * Base Path: /api/inventory
 */
router.get('/', protect, authorizeRoles('Nurse', 'Admin'), getAllInventoryItems);
router.post('/', protect, authorizeRoles('Admin'), createInventoryItem);
router.patch('/:id/adjust', protect, authorizeRoles('Admin'), adjustInventoryStock);

module.exports = router;
