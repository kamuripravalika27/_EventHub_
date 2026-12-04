import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw, Lock, Sparkles, Eraser } from 'lucide-react';
import { eventsApi, holdsApi } from '../services/api';
import SeatMap from '../components/SeatMap';
import { formatEventDate, formatEventTime } from '../components/EventCard';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function SeatSelectionPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const { toast } = useToast();

  const [event, setEvent] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [quickPickCount, setQuickPickCount] = useState(2);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reserving, setReserving] = useState(false);

  const loadEvent = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await eventsApi.getById(id);
        const ev = res.data.event;
        setEvent(ev);
        // Drop any selected seats that became held/booked while browsing
        const availableSet = new Set(
          (ev.seats || []).filter((s) => s.status === 'available').map((s) => s.id)
        );
        setSelectedIds((prev) => prev.filter((sid) => availableSet.has(sid)));
      } catch (err) {
        toast.error(err.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id, toast]
  );

  useEffect(() => {
    loadEvent();
    const poll = setInterval(() => loadEvent(true), 10000);
    return () => clearInterval(poll);
  }, [loadEvent]);

  const selectedSeats = useMemo(() => {
    if (!event?.seats) return [];
    const set = new Set(selectedIds);
    return event.seats.filter((s) => set.has(s.id));
  }, [event, selectedIds]);

  const handleToggleSeat = (seat) => {
    setSelectedIds((prev) =>
      prev.includes(seat.id) ? prev.filter((x) => x !== seat.id) : [...prev, seat.id]
    );
  };

  const handleQuickPick = () => {
    if (!event?.seats) return;
    const count = Math.max(1, Number(quickPickCount) || 1);
    const available = event.seats.filter((s) => s.status === 'available');
    if (available.length < count) {
      toast.error(`Only ${available.length} seat(s) are currently available.`);
      return;
    }
    setSelectedIds(available.slice(0, count).map((s) => s.id));
  };

  const handleReserveHold = async () => {
    if (!isAuthenticated) {
      toast.info('Please sign in to hold seats for 2 minutes.');
      navigate('/login', { state: { from: location.pathname } });
      return;
    }
    if (selectedIds.length === 0) {
      toast.error('Please select at least 1 seat from the map.');
      return;
    }

    setReserving(true);
    try {
      const res = await holdsApi.create(id, { seatIds: selectedIds });
      const hold = res.data.hold;
      toast.success(
        `Held ${hold.seat_count} seat(s) (${hold.seats.map((s) => s.seat_label).join(', ')}) for 2 minutes.`
      );
      navigate(`/holds/${hold.id}/confirm`);
    } catch (err) {
      toast.error(err.message);
      await loadEvent(true);
    } finally {
      setReserving(false);
    }
  };

  if (loading) {
    return (
      <div className="container page-loading">
        <div className="spinner" />
        <p>Loading live seat map...</p>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="container page-section">
        <div className="empty-card">
          <h2>Event not found</h2>
          <Link to="/events" className="btn btn-primary">
            Back to Events
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container page-section">
      <div className="breadcrumb-row">
        <Link to={`/events/${event.id}`} className="back-link">
          <ArrowLeft size={16} /> Back to Event Details
        </Link>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => loadEvent(true)}
          disabled={refreshing}
        >
          <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
          Sync Seats
        </button>
      </div>

      <div className="seat-page-header">
        <div>
          <h1>Select Your Seats — {event.name}</h1>
          <p>
            {formatEventDate(event.event_date)} • {formatEventTime(event.event_date)} •{' '}
            {event.venue}
          </p>
        </div>

        <div className="quick-pick-bar">
          <label htmlFor="quick-pick-num">Quick-pick seats:</label>
          <input
            id="quick-pick-num"
            type="number"
            min={1}
            max={Math.max(1, event.available_seats)}
            value={quickPickCount}
            onChange={(e) => setQuickPickCount(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleQuickPick}
            disabled={event.available_seats <= 0}
          >
            <Sparkles size={14} /> Auto-Select
          </button>
          {selectedIds.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSelectedIds([])}
            >
              <Eraser size={14} /> Clear
            </button>
          )}
        </div>
      </div>

      <div className="seat-selection-layout">
        <SeatMap
          seats={event.seats}
          selectedSeatIds={selectedIds}
          onToggleSeat={handleToggleSeat}
          disabled={reserving || event.status === 'cancelled'}
        />

        <aside className="reservation-summary-card">
          <h2>Reservation Summary</h2>
          <div className="summary-row">
            <span>Available Seats</span>
            <strong>
              {event.available_seats} / {event.capacity}
            </strong>
          </div>
          <div className="summary-row">
            <span>Selected Count</span>
            <strong>{selectedSeats.length}</strong>
          </div>

          <div className="selected-seats-box">
            <span className="meta-label">Selected Seat Labels</span>
            {selectedSeats.length === 0 ? (
              <p className="muted-text">Click seats on the map to select 1 or more spots.</p>
            ) : (
              <div className="seat-chips">
                {selectedSeats.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className="seat-chip"
                    onClick={() => handleToggleSeat(s)}
                    title="Click to deselect"
                  >
                    {s.seat_label} ×
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="hold-info-callout">
            <Lock size={15} />
            <span>
              Reserving places an exclusive <strong>2-minute temporary hold</strong> on these
              exact seats while you confirm.
            </span>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={
              reserving ||
              selectedSeats.length === 0 ||
              event.status === 'cancelled'
            }
            onClick={handleReserveHold}
          >
            {reserving
              ? 'Locking Seats...'
              : `Reserve ${selectedSeats.length || ''} Seat${selectedSeats.length === 1 ? '' : 's'} (2:00 Hold)`}
          </button>
        </aside>
      </div>
    </div>
  );
}
