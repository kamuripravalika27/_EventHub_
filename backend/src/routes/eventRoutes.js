const express = require('express');
const eventController = require('../controllers/eventController');
const holdController = require('../controllers/holdController');
const { authenticate, optionalAuthenticate, requireRole } = require('../middleware/auth');
const { assertUUIDParam } = require('../middleware/validate');

const router = express.Router();

router.get('/', optionalAuthenticate, eventController.listEvents);
router.post('/', authenticate, requireRole('organiser'), eventController.createEvent);

router.get('/:id', assertUUIDParam('id'), optionalAuthenticate, eventController.getEvent);
router.put(
  '/:id',
  assertUUIDParam('id'),
  authenticate,
  requireRole('organiser'),
  eventController.updateEvent
);
router.delete(
  '/:id',
  assertUUIDParam('id'),
  authenticate,
  requireRole('organiser'),
  eventController.deleteEvent
);

// Temporary seat hold creation on an event
router.post('/:id/holds', assertUUIDParam('id'), authenticate, holdController.createHold);

module.exports = router;
