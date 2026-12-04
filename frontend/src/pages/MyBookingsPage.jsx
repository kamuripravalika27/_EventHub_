import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ticket,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Calendar,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { bookingsApi, holdsApi } from '../services/api';
import CountdownTimer from '../components/CountdownTimer';
import { formatEventDate, formatEventTime } from '../components/EventCard';
import { useToast } from '../context/ToastContext';

const TABS = [
  { key: 'activeHolds', label: 'Active Holds' },
  { key: 'confirmedBookings', label: 'Confirmed Bookings' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'expiredHolds', label: 'Expired' },
];

export default function MyBookingsPage() {
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState('activeHolds');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await bookingsApi.getMyDashboard();
      setData(res.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleCancelHold = async (holdId) => {
    setBusyId(holdId);
    try {
      await holdsApi.cancel(holdId);
      toast.info('Hold cancelled and seats released.');
      await loadDashboard();
    } catch (err) {
      toast.error(err.message);
      await loadDashboard();
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelBooking = async (bookingId) => {
    setBusyId(bookingId);
    try {
      await bookingsApi.cancel(bookingId);
      toast.info('Booking cancelled and seats released.');
      await loadDashboard();
    } catch (err) {
      toast.error(err.message);
      await loadDashboard();
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="container page-loading">
        <div className="spinner" />
        <p>Loading your bookings and active holds...</p>
      </div>
    );
  }

  const activeHolds = data?.activeHolds || [];
  const confirmedBookings = data?.confirmedBookings || [];
  const cancelledBookings = data?.cancelledBookings || [];
  const cancelledHolds = data?.cancelledHolds || [];
  const expiredHolds = data?.expiredHolds || [];
  const totalCancelled = cancelledBookings.length + cancelledHolds.length;

  return (
    <div className="container page-section">
      <div className="page-header-row">
        <div>
          <h1>My Bookings Dashboard</h1>
          <p>Track live 2-minute holds, confirmed tickets, cancellations, and expired reservations.</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadDashboard}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <Clock className="stat-icon amber" size={20} />
          <div>
            <span className="stat-value">{activeHolds.length}</span>
            <span className="stat-label">Active Holds</span>
          </div>
        </div>
        <div className="stat-card">
          <CheckCircle2 className="stat-icon emerald" size={20} />
          <div>
            <span className="stat-value">{confirmedBookings.length}</span>
            <span className="stat-label">Confirmed Bookings</span>
          </div>
        </div>
        <div className="stat-card">
          <XCircle className="stat-icon rose" size={20} />
          <div>
            <span className="stat-value">{totalCancelled}</span>
            <span className="stat-label">Cancelled</span>
          </div>
        </div>
        <div className="stat-card">
          <AlertTriangle className="stat-icon slate" size={20} />
          <div>
            <span className="stat-value">{expiredHolds.length}</span>
            <span className="stat-label">Expired Holds</span>
          </div>
        </div>
      </div>

      <div className="tabs-row" role="tablist">
        {TABS.map((tab) => {
          const count =
            tab.key === 'cancelled'
              ? totalCancelled
              : (data?.[tab.key] || []).length;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              className={`tab-btn ${activeTab === tab.key ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label} <span className="tab-count">{count}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'activeHolds' && (
        <div className="bookings-list">
          {activeHolds.length === 0 ? (
            <div className="empty-card">
              <Ticket size={30} />
              <h3>No active seat holds</h3>
              <p>Browse events and pick seats to start a 2-minute reservation.</p>
              <Link to="/events" className="btn btn-primary">
                Browse Events
              </Link>
            </div>
          ) : (
            activeHolds.map((hold) => (
              <div key={hold.id} className="booking-item-card active-hold">
                <div className="booking-item-main">
                  <div className="booking-item-top">
                    <span className="badge badge-warning">ACTIVE HOLD</span>
                    <CountdownTimer
                      expiresAt={hold.expires_at}
                      compact
                      onExpire={loadDashboard}
                    />
                  </div>
                  <h3>{hold.event_name}</h3>
                  <div className="booking-meta">
                    <span>
                      <Calendar size={14} /> {formatEventDate(hold.event_date)} •{' '}
                      {formatEventTime(hold.event_date)}
                    </span>
                    <span>
                      <MapPin size={14} /> {hold.venue}
                    </span>
                  </div>
                  <div className="booking-seats-row">
                    <span>{hold.seat_count} seat(s):</span>
                    {(hold.seats || []).map((s) => (
                      <span key={s.id} className="seat-chip">
                        {s.seat_label}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="booking-item-actions">
                  <Link to={`/holds/${hold.id}/confirm`} className="btn btn-primary btn-sm">
                    Confirm Booking
                  </Link>
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    disabled={busyId === hold.id}
                    onClick={() => handleCancelHold(hold.id)}
                  >
                    {busyId === hold.id ? 'Cancelling...' : 'Cancel Hold'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'confirmedBookings' && (
        <div className="bookings-list">
          {confirmedBookings.length === 0 ? (
            <div className="empty-card">
              <h3>No confirmed bookings yet</h3>
              <Link to="/events" className="btn btn-primary">
                Discover Events
              </Link>
            </div>
          ) : (
            confirmedBookings.map((b) => (
              <div key={b.id} className="booking-item-card">
                <div className="booking-item-main">
                  <div className="booking-item-top">
                    <span className="badge badge-success">CONFIRMED</span>
                    <code className="mono-code">#{b.id.slice(0, 8)}</code>
                  </div>
                  <h3>{b.event_name}</h3>
                  <div className="booking-meta">
                    <span>
                      <Calendar size={14} /> {formatEventDate(b.event_date)} •{' '}
                      {formatEventTime(b.event_date)}
                    </span>
                    <span>
                      <MapPin size={14} /> {b.venue}
                    </span>
                  </div>
                  <div className="booking-seats-row">
                    <span>{b.seat_count} seat(s):</span>
                    {(b.seats || []).map((s) => (
                      <span key={s.id} className="seat-chip confirmed">
                        {s.seat_label}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="booking-item-actions">
                  <Link to={`/events/${b.event_id}`} className="btn btn-secondary btn-sm">
                    View Event
                  </Link>
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    disabled={busyId === b.id}
                    onClick={() => handleCancelBooking(b.id)}
                  >
                    {busyId === b.id ? 'Cancelling...' : 'Cancel Booking'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'cancelled' && (
        <div className="bookings-list">
          {totalCancelled === 0 ? (
            <div className="empty-card">
              <h3>No cancelled bookings or holds</h3>
            </div>
          ) : (
            <>
              {cancelledBookings.map((b) => (
                <div key={b.id} className="booking-item-card muted">
                  <div className="booking-item-main">
                    <div className="booking-item-top">
                      <span className="badge badge-danger">CANCELLED BOOKING</span>
                      <code className="mono-code">#{b.id.slice(0, 8)}</code>
                    </div>
                    <h3>{b.event_name}</h3>
                    <div className="booking-meta">
                      <span>
                        <Calendar size={14} /> {formatEventDate(b.event_date)}
                      </span>
                      <span>{b.seat_count} seat(s) released</span>
                    </div>
                  </div>
                </div>
              ))}
              {cancelledHolds.map((h) => (
                <div key={h.id} className="booking-item-card muted">
                  <div className="booking-item-main">
                    <div className="booking-item-top">
                      <span className="badge badge-danger">CANCELLED HOLD</span>
                    </div>
                    <h3>{h.event_name}</h3>
                    <div className="booking-meta">
                      <span>
                        <Calendar size={14} /> {formatEventDate(h.event_date)}
                      </span>
                      <span>{h.seat_count} seat(s) released</span>
                    </div>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {activeTab === 'expiredHolds' && (
        <div className="bookings-list">
          {expiredHolds.length === 0 ? (
            <div className="empty-card">
              <h3>No expired reservations</h3>
            </div>
          ) : (
            expiredHolds.map((h) => (
              <div key={h.id} className="booking-item-card muted">
                <div className="booking-item-main">
                  <div className="booking-item-top">
                    <span className="badge badge-neutral">EXPIRED HOLD</span>
                    <span className="muted-text">
                      Expired {new Date(h.expires_at).toLocaleString()}
                    </span>
                  </div>
                  <h3>{h.event_name}</h3>
                  <div className="booking-meta">
                    <span>
                      <Calendar size={14} /> {formatEventDate(h.event_date)}
                    </span>
                    <span>
                      {h.seat_count} seat(s) ({(h.seats || []).map((s) => s.seat_label).join(', ')})
                    </span>
                  </div>
                </div>
                <div className="booking-item-actions">
                  <Link to={`/events/${h.event_id}/seats`} className="btn btn-secondary btn-sm">
                    Re-book Seats
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
