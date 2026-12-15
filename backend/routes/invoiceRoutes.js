const express = require('express');
const {
  getAllInvoices,
  getMyInvoices,
  markInvoicePaid,
  uploadInvoicePaymentSlip,
} = require('../controllers/invoiceController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { uploadPaymentSlip } = require('../middleware/uploadMiddleware');

const router = express.Router();

/**
 * Automated Clinical Billing & POS Settlement Routes
 * Base Path: /api/invoices
 */
router.get('/my', protect, authorizeRoles('Patient'), getMyInvoices);
router.get('/', protect, authorizeRoles('Admin'), getAllInvoices);
router.post(
  '/:id/upload-slip',
  protect,
  authorizeRoles('Patient', 'Admin'),
  uploadPaymentSlip,
  uploadInvoicePaymentSlip
);
router.patch('/:id/pay', protect, authorizeRoles('Admin'), markInvoicePaid);

module.exports = router;
