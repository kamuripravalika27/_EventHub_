import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, Edit3, Trash2, Ban, Users, Calendar, MapPin } from 'lucide-react';
import { eventsApi } from '../services/api';
import { formatEventDate, formatEventTime } from '../components/EventCard';
import { useToast } from '../context/ToastContext';

export default function OrganiserDashboardPage() {
  const { toast } = useToast();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const loadMyEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await eventsApi.list({ mine: 'true', includeCancelled: 'true' });
      setEvents(res.data.events || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadMyEvents();
  }, [loadMyEvents]);

  const handleAction = async (ev, mode) => {
    const label = mode === 'cancel' ? 'cancel' : 'permanently delete';
    if (!window.confirm(`Are you sure you want to ${label} "${ev.name}"?`)) {
      return;
    }
    setBusyId(ev.id);
    try {
      await eventsApi.remove(ev.id, mode);
      toast.success(
        mode === 'cancel'
          ? `"${ev.name}" cancelled and seats released.`
          : `"${ev.name}" deleted.`
      );
      await loadMyEvents();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="container page-section">
      <div className="page-header-row">
        <div>
          <h1>Organiser Dashboard</h1>
          <p>Manage your events, capacities, and real-time seat occupancy.</p>
        </div>
        <Link to="/organiser/events/new" className="btn btn-primary">
          <CalendarPlus size={17} /> Create Event
        </Link>
      </div>

      {loading ? (
        <div className="page-loading">
          <div className="spinner" />
          <p>Loading your events...</p>
        </div>
      ) : events.length === 0 ? (
        <div className="empty-card">
          <h3>You haven&apos;t created any events yet</h3>
          <p>Launch your first event and EventHub will automatically generate its seat map.</p>
          <Link to="/organiser/events/new" className="btn btn-primary">
            Create Your First Event
          </Link>
        </div>
      ) : (
        <div className="org-events-list">
          {events.map((ev) => {
            const bookedPct = Math.round((ev.confirmed_bookings / ev.capacity) * 100);
            const heldPct = Math.round((ev.active_holds / ev.capacity) * 100);

            return (
              <div key={ev.id} className="org-event-card">
                <div className="org-event-info">
                  <div className="booking-item-top">
                    <span className="badge badge-category">{ev.category}</span>
                    <span
                      className={`badge ${
                        ev.status === 'active' ? 'badge-success' : 'badge-danger'
                      }`}
                    >
                      {ev.status.toUpperCase()}
                    </span>
                  </div>
                  <h3>{ev.name}</h3>
                  <div className="booking-meta">
                    <span>
                      <Calendar size={14} /> {formatEventDate(ev.event_date)} •{' '}
                      {formatEventTime(ev.event_date)}
                    </span>
                    <span>
                      <MapPin size={14} /> {ev.venue}
                    </span>
                    <span>
                      <Users size={14} /> Capacity: {ev.capacity}
                    </span>
                  </div>

                  <div className="org-inventory-bar">
                    <div className="stacked-track">
                      <div className="bar-booked" style={{ width: `${bookedPct}%` }} />
                      <div className="bar-held" style={{ width: `${heldPct}%` }} />
                    </div>
                    <div className="org-inventory-numbers">
                      <span className="dot-booked">{ev.confirmed_bookings} Confirmed</span>
                      <span className="dot-held">{ev.active_holds} On Hold</span>
                      <span className="dot-avail">{ev.available_seats} Available</span>
                    </div>
                  </div>
                </div>

                <div className="org-event-actions">
                  <Link to={`/events/${ev.id}/seats`} className="btn btn-secondary btn-sm">
                    Seat Map
                  </Link>
                  <Link
                    to={`/organiser/events/${ev.id}/edit`}
                    className="btn btn-secondary btn-sm"
                  >
                    <Edit3 size={14} /> Edit
                  </Link>
                  {ev.status === 'active' && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={busyId === ev.id}
                      onClick={() => handleAction(ev, 'cancel')}
                    >
                      <Ban size={14} /> Cancel
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    disabled={busyId === ev.id}
                    onClick={() => handleAction(ev, 'delete')}
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
