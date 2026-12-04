import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  MapPin,
  ShieldCheck,
  KeyRound,
  ArrowLeft,
} from 'lucide-react';
import {
  getOrCreateHoldIdempotencyKey,
  holdsApi,
} from '../services/api';
import CountdownTimer from '../components/CountdownTimer';
import { formatEventDate, formatEventTime } from '../components/EventCard';
import { useToast } from '../context/ToastContext';

export default function BookingConfirmationPage() {
  const { id: holdId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [hold, setHold] = useState(null);
  const [booking, setBooking] = useState(null);
  const [idempotencyKey] = useState(() => getOrCreateHoldIdempotencyKey(holdId));
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const loadHold = useCallback(async () => {
    setLoading(true);
    try {
      const res = await holdsApi.getById(holdId);
      setHold(res.data.hold);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [holdId, toast]);

  useEffect(() => {
    loadHold();
  }, [loadHold]);

  const handleConfirm = async () => {
    setConfirming(true);
    try {
      const res = await holdsApi.confirm(holdId, idempotencyKey);
      setBooking(res.data.booking);
      toast.success(
        res.idempotentReplay
          ? 'Returned your already-confirmed booking (idempotency protected).'
          : 'Booking confirmed! Your seats are locked in.'
      );
    } catch (err) {
      toast.error(err.message);
      await loadHold();
    } finally {
      setConfirming(false);
    }
  };

  const handleCancelHold = async () => {
    setCancelling(true);
    try {
      const res = await holdsApi.cancel(holdId);
      setHold(res.data.hold);
      toast.info('Hold cancelled and seats released.');
    } catch (err) {
      toast.error(err.message);
      await loadHold();
    } finally {
      setCancelling(false);
    }
  };

  const handleExpire = useCallback(() => {
    loadHold();
  }, [loadHold]);

  if (loading) {
    return (
      <div className="container page-loading">
        <div className="spinner" />
        <p>Loading your temporary seat hold...</p>
      </div>
    );
  }

  if (!hold) {
    return (
      <div className="container page-section">
        <div className="empty-card">
          <h2>Hold not found</h2>
          <Link to="/events" className="btn btn-primary">
            Browse Events
          </Link>
        </div>
      </div>
    );
  }

  if (booking) {
    return (
      <div className="container page-section">
        <div className="confirmation-card success-state">
          <div className="status-hero success">
            <CheckCircle2 size={44} />
            <h1>Booking Confirmed!</h1>
            <p>Your seats are permanently reserved. Show this booking ID at the venue.</p>
          </div>

          <div className="ticket-details-grid">
            <div>
              <span className="meta-label">Event</span>
              <strong>{booking.event_name}</strong>
            </div>
            <div>
              <span className="meta-label">Date & Time</span>
              <strong>
                {formatEventDate(booking.event_date)} • {formatEventTime(booking.event_date)}
              </strong>
            </div>
            <div>
              <span className="meta-label">Venue</span>
              <strong>{booking.venue}</strong>
            </div>
            <div>
              <span className="meta-label">Confirmed Seats ({booking.seat_count})</span>
              <div className="seat-chips">
                {(booking.seats || []).map((s) => (
                  <span key={s.id} className="seat-chip confirmed">
                    {s.seat_label}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <span className="meta-label">Booking ID</span>
              <code className="mono-code">{booking.id}</code>
            </div>
            <div>
              <span className="meta-label">Idempotency Key</span>
              <code className="mono-code">{booking.idempotency_key}</code>
            </div>
          </div>

          <div className="confirmation-actions">
            <Link to="/my-bookings" className="btn btn-primary">
              Go to My Bookings
            </Link>
            <Link to="/events" className="btn btn-secondary">
              Browse More Events
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isExpired = hold.status === 'expired';
  const isCancelled = hold.status === 'cancelled';
  const isConfirmed = hold.status === 'confirmed';
  const isActive = hold.status === 'active';

  return (
    <div className="container page-section">
      <div className="breadcrumb-row">
        <Link to={`/events/${hold.event_id}/seats`} className="back-link">
          <ArrowLeft size={16} /> Back to Seat Map
        </Link>
      </div>

      <div className="confirmation-card">
        <div className="confirm-header">
          <div>
            <span className={`badge badge-${isActive ? 'warning' : isConfirmed ? 'success' : 'danger'}`}>
              Hold Status: {hold.status.toUpperCase()}
            </span>
            <h1>Confirm Your Reservation</h1>
          </div>

          {isActive && (
            <div className="timer-block">
              <CountdownTimer expiresAt={hold.expires_at} onExpire={handleExpire} />
              <span className="expires-at-text">
                Expires at {new Date(hold.expires_at).toLocaleTimeString()}
              </span>
            </div>
          )}
        </div>

        {(isExpired || isCancelled) && (
          <div className="alert alert-error">
            <XCircle size={18} />
            <span>
              {isExpired
                ? 'This 2-minute hold has expired and its seats have been automatically released.'
                : 'This hold was cancelled and its seats were released.'}
            </span>
          </div>
        )}

        <div className="ticket-details-grid">
          <div>
            <span className="meta-label">Event</span>
            <strong>{hold.event_name}</strong>
          </div>
          <div>
            <span className="meta-label">
              <Calendar size={13} /> Date & Time
            </span>
            <strong>
              {formatEventDate(hold.event_date)} • {formatEventTime(hold.event_date)}
            </strong>
          </div>
          <div>
            <span className="meta-label">
              <MapPin size={13} /> Venue
            </span>
            <strong>{hold.venue}</strong>
          </div>
          <div>
            <span className="meta-label">Reserved Seats ({hold.seat_count})</span>
            <div className="seat-chips">
              {(hold.seats || []).map((s) => (
                <span key={s.id} className="seat-chip">
                  {s.seat_label}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="idempotency-box">
          <KeyRound size={16} />
          <div>
            <strong>Idempotent Confirmation Key</strong>
            <p>
              Protected against double-clicks and network retries:{' '}
              <code className="mono-code">{idempotencyKey}</code>
            </p>
          </div>
        </div>

        <div className="confirmation-actions">
          {isActive ? (
            <>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={handleConfirm}
                disabled={confirming || cancelling}
              >
                <ShieldCheck size={18} />
                {confirming ? 'Confirming Booking...' : 'Confirm Booking'}
              </button>
              <button
                type="button"
                className="btn btn-danger-outline"
                onClick={handleCancelHold}
                disabled={confirming || cancelling}
              >
                {cancelling ? 'Cancelling...' : 'Cancel Hold & Release Seats'}
              </button>
            </>
          ) : isConfirmed ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('/my-bookings')}
            >
              View in My Bookings
            </button>
          ) : (
            <Link to={`/events/${hold.event_id}/seats`} className="btn btn-primary">
              <Clock size={16} /> Select Seats Again
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
