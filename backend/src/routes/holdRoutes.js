const express = require('express');
const holdController = require('../controllers/holdController');
const bookingController = require('../controllers/bookingController');
const { authenticate } = require('../middleware/auth');
const { assertUUIDParam } = require('../middleware/validate');

const router = express.Router();

router.get('/:id', assertUUIDParam('id'), authenticate, holdController.getHold);
router.delete('/:id', assertUUIDParam('id'), authenticate, holdController.cancelHold);
router.post('/:id/confirm', assertUUIDParam('id'), authenticate, bookingController.confirmHold);

module.exports = router;
