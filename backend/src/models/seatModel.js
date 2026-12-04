function indexToRowLabel(rowIndex) {
  let index = rowIndex;
  let label = '';
  while (index >= 0) {
    label = String.fromCharCode(65 + (index % 26)) + label;
    index = Math.floor(index / 26) - 1;
  }
  return label;
}

function computeSeatCoordinates(seatNumber, seatsPerRow = 10) {
  const zeroBased = seatNumber - 1;
  const rowIndex = Math.floor(zeroBased / seatsPerRow);
  const colNumber = (zeroBased % seatsPerRow) + 1;
  const rowLabel = indexToRowLabel(rowIndex);
  return {
    seatNumber,
    rowLabel,
    colNumber,
    seatLabel: `${rowLabel}${colNumber}`,
  };
}

async function createSeatsRange(client, eventId, startSeatNumber, endSeatNumber, seatsPerRow = 10) {
  if (endSeatNumber < startSeatNumber) return;

  const seatNumbers = [];
  const rowLabels = [];
  const colNumbers = [];
  const seatLabels = [];

  for (let n = startSeatNumber; n <= endSeatNumber; n++) {
    const coords = computeSeatCoordinates(n, seatsPerRow);
    seatNumbers.push(coords.seatNumber);
    rowLabels.push(coords.rowLabel);
    colNumbers.push(coords.colNumber);
    seatLabels.push(coords.seatLabel);
  }

  await client.query(
    `INSERT INTO event_seats (event_id, seat_number, row_label, col_number, seat_label)
     SELECT $1, u.seat_number, u.row_label, u.col_number, u.seat_label
     FROM UNNEST($2::int[], $3::text[], $4::int[], $5::text[])
       AS u(seat_number, row_label, col_number, seat_label)`,
    [eventId, seatNumbers, rowLabels, colNumbers, seatLabels]
  );
}

async function findByEventId(client, eventId, currentUserId = null) {
  const { rows } = await client.query(
    `SELECT
       es.id,
       es.event_id,
       es.seat_number,
       es.row_label,
       es.col_number,
       es.seat_label,
       es.status,
       es.hold_id,
       CASE WHEN $2::uuid IS NOT NULL AND h.user_id = $2::uuid THEN true ELSE false END AS is_held_by_me,
       CASE WHEN $2::uuid IS NOT NULL AND b.user_id = $2::uuid THEN true ELSE false END AS is_booked_by_me
     FROM event_seats es
     LEFT JOIN holds h ON h.id = es.hold_id
     LEFT JOIN bookings b ON b.id = es.booking_id
     WHERE es.event_id = $1
     ORDER BY es.seat_number ASC`,
    [eventId, currentUserId]
  );
  return rows;
}

module.exports = {
  computeSeatCoordinates,
  createSeatsRange,
  findByEventId,
};
