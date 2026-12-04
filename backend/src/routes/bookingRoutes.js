const express = require('express');
const bookingController = require('../controllers/bookingController');
const { authenticate } = require('../middleware/auth');
const { assertUUIDParam } = require('../middleware/validate');

const router = express.Router();

router.get('/my', authenticate, bookingController.getMyBookings);
router.get('/:id', assertUUIDParam('id'), authenticate, bookingController.getBookingById);
router.delete('/:id', assertUUIDParam('id'), authenticate, bookingController.cancelBooking);

module.exports = router;
