import { useMemo } from 'react';

export default function SeatMap({
  seats = [],
  selectedSeatIds = [],
  onToggleSeat,
  disabled = false,
}) {
  const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

  const rows = useMemo(() => {
    const grouped = new Map();
    for (const seat of seats) {
      if (!grouped.has(seat.row_label)) {
        grouped.set(seat.row_label, []);
      }
      grouped.get(seat.row_label).push(seat);
    }
    return Array.from(grouped.entries());
  }, [seats]);

  if (seats.length === 0) {
    return <div className="empty-state">No seats configured for this event.</div>;
  }

  return (
    <div className="seat-map-card">
      <div className="stage-banner">
        <div className="stage-arc" />
        <span>STAGE / MAIN VIEW</span>
      </div>

      <div className="seat-legend">
        <span className="legend-item">
          <span className="seat-swatch available" /> Available
        </span>
        <span className="legend-item">
          <span className="seat-swatch selected" /> Selected
        </span>
        <span className="legend-item">
          <span className="seat-swatch held-me" /> Your Hold
        </span>
        <span className="legend-item">
          <span className="seat-swatch held-other" /> On Hold
        </span>
        <span className="legend-item">
          <span className="seat-swatch booked" /> Booked
        </span>
      </div>

      <div className="seat-grid-scroll">
        <div className="seat-grid" role="group" aria-label="Interactive venue seat map">
          {rows.map(([rowLabel, rowSeats]) => (
            <div className="seat-row" key={rowLabel}>
              <span className="row-label" aria-hidden="true">
                {rowLabel}
              </span>
              <div className="row-seats">
                {rowSeats.map((seat, idx) => {
                  const isSelected = selectedSet.has(seat.id);
                  const isAvailable = seat.status === 'available';
                  const isHeldByMe = seat.status === 'held' && seat.is_held_by_me;
                  const isHeldByOther = seat.status === 'held' && !seat.is_held_by_me;
                  const isBooked = seat.status === 'booked';

                  let stateClass = 'available';
                  let stateLabel = 'Available';
                  if (isSelected) {
                    stateClass = 'selected';
                    stateLabel = 'Selected';
                  } else if (isHeldByMe) {
                    stateClass = 'held-me';
                    stateLabel = 'Held by you';
                  } else if (isHeldByOther) {
                    stateClass = 'held-other';
                    stateLabel = 'On temporary hold';
                  } else if (isBooked) {
                    stateClass = 'booked';
                    stateLabel = seat.is_booked_by_me ? 'Booked by you' : 'Booked';
                  }

                  const addAisleGap = idx === 5 && rowSeats.length > 6;

                  return (
                    <button
                      key={seat.id}
                      type="button"
                      disabled={disabled || !isAvailable}
                      onClick={() => isAvailable && onToggleSeat(seat)}
                      className={`seat-btn ${stateClass} ${addAisleGap ? 'aisle-gap' : ''}`}
                      title={`Seat ${seat.seat_label} — ${stateLabel}`}
                      aria-label={`Seat ${seat.seat_label}, ${stateLabel}`}
                      aria-pressed={isSelected}
                    >
                      {seat.seat_label}
                    </button>
                  );
                })}
              </div>
              <span className="row-label" aria-hidden="true">
                {rowLabel}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
