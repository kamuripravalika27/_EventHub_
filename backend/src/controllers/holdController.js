const holdService = require('../services/holdService');

async function createHold(req, res, next) {
  try {
    const hold = await holdService.createHold(
      req.user,
      req.params.id,
      req.body || {}
    );
    return res.status(201).json({
      success: true,
      message: 'Seats reserved on a temporary 2-minute hold.',
      data: { hold },
    });
  } catch (err) {
    return next(err);
  }
}

async function getHold(req, res, next) {
  try {
    const hold = await holdService.getHold(req.user, req.params.id);
    return res.status(200).json({
      success: true,
      data: { hold },
    });
  } catch (err) {
    return next(err);
  }
}

async function cancelHold(req, res, next) {
  try {
    const hold = await holdService.cancelHold(req.user, req.params.id);
    return res.status(200).json({
      success: true,
      message: 'Hold cancelled and seats released.',
      data: { hold },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createHold,
  getHold,
  cancelHold,
};
