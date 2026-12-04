const bookingService = require('../services/bookingService');

async function confirmHold(req, res, next) {
  try {
    const idempotencyKey =
      req.get('Idempotency-Key') ||
      req.body?.idempotency_key ||
      req.body?.idempotencyKey;

    const { idempotentReplay, booking } = await bookingService.confirmHold(
      req.user,
      req.params.id,
      idempotencyKey
    );

    return res.status(idempotentReplay ? 200 : 201).json({
      success: true,
      message: idempotentReplay
        ? 'Booking already confirmed for this idempotency key.'
        : 'Booking confirmed successfully.',
      idempotentReplay,
      data: { booking },
    });
  } catch (err) {
    return next(err);
  }
}

async function getMyBookings(req, res, next) {
  try {
    const dashboard = await bookingService.getMyBookings(req.user);
    return res.status(200).json({
      success: true,
      data: dashboard,
    });
  } catch (err) {
    return next(err);
  }
}

async function getBookingById(req, res, next) {
  try {
    const booking = await bookingService.getBookingById(
      req.user,
      req.params.id
    );
    return res.status(200).json({
      success: true,
      data: { booking },
    });
  } catch (err) {
    return next(err);
  }
}

async function cancelBooking(req, res, next) {
  try {
    const booking = await bookingService.cancelBooking(
      req.user,
      req.params.id
    );
    return res.status(200).json({
      success: true,
      message: 'Booking cancelled and seats released.',
      data: { booking },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  confirmHold,
  getMyBookings,
  getBookingById,
  cancelBooking,
};
