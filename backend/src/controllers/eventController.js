const eventService = require('../services/eventService');

async function createEvent(req, res, next) {
  try {
    const event = await eventService.createEvent(req.user, req.body || {});
    return res.status(201).json({
      success: true,
      message: 'Event created successfully.',
      data: { event },
    });
  } catch (err) {
    return next(err);
  }
}

async function listEvents(req, res, next) {
  try {
    const { search, date, category, mine, includeCancelled } = req.query;
    const organiserId = mine === 'true' && req.user ? req.user.id : null;
    const events = await eventService.listEvents({
      search,
      date,
      category,
      organiserId,
      includeCancelled: includeCancelled === 'true' && Boolean(organiserId),
    });
    return res.status(200).json({
      success: true,
      data: { events },
    });
  } catch (err) {
    return next(err);
  }
}

async function getEvent(req, res, next) {
  try {
    const event = await eventService.getEventDetails(
      req.params.id,
      req.user ? req.user.id : null
    );
    return res.status(200).json({
      success: true,
      data: { event },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateEvent(req, res, next) {
  try {
    const event = await eventService.updateEvent(
      req.user,
      req.params.id,
      req.body || {}
    );
    return res.status(200).json({
      success: true,
      message: 'Event updated successfully.',
      data: { event },
    });
  } catch (err) {
    return next(err);
  }
}

async function deleteEvent(req, res, next) {
  try {
    const mode = req.query.mode === 'cancel' ? 'cancel' : 'delete';
    const result = await eventService.deleteOrCancelEvent(
      req.user,
      req.params.id,
      mode
    );
    return res.status(200).json({
      success: true,
      message:
        result.action === 'cancelled'
          ? 'Event cancelled and seats released.'
          : 'Event deleted successfully.',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createEvent,
  listEvents,
  getEvent,
  updateEvent,
  deleteEvent,
};
