const express = require('express');
const {
  getAllAppointments,
  getActiveNurses,
  getActivePatients,
  createAppointment,
  assignNurseToAppointment,
  updateAppointmentStatus,
} = require('../controllers/appointmentController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * Booking & Nurse Assignment Grid Routes
 * Base Path: /api/appointments
 */
router.get('/nurses', protect, authorizeRoles('Admin'), getActiveNurses);
router.get('/patients', protect, authorizeRoles('Admin'), getActivePatients);
router.get('/', protect, authorizeRoles('Admin', 'Nurse', 'Patient'), getAllAppointments);
router.post('/', protect, authorizeRoles('Admin'), createAppointment);
router.patch('/:id/assign', protect, authorizeRoles('Admin'), assignNurseToAppointment);
router.patch('/:id/status', protect, authorizeRoles('Admin', 'Nurse'), updateAppointmentStatus);

module.exports = router;
