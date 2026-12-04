import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Calendar,
  MapPin,
  Users,
  User,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { eventsApi } from '../services/api';
import { formatEventDate, formatEventTime } from '../components/EventCard';
import { useToast } from '../context/ToastContext';

export default function EventDetailsPage() {
  const { id } = useParams();
  const { toast } = useToast();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadEvent = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await eventsApi.getById(id);
        setEvent(res.data.event);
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
  }, [loadEvent]);

  if (loading) {
    return (
      <div className="container page-loading">
        <div className="spinner" />
        <p>Loading event details...</p>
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

  const isUnavailable = event.status === 'cancelled' || event.available_seats <= 0;

  return (
    <div className="container page-section">
      <div className="breadcrumb-row">
        <Link to="/events" className="back-link">
          <ArrowLeft size={16} /> Back to Events
        </Link>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => loadEvent(true)}
          disabled={refreshing}
        >
          <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
          Refresh Availability
        </button>
      </div>

      <div className="event-details-layout">
        <div className="event-details-main">
          <div
            className="event-hero-banner"
            style={{
              backgroundImage: event.image_url
                ? `url(${event.image_url})`
                : 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #f43f5e 100%)',
            }}
          >
            <div className="event-hero-overlay">
              <span className="badge badge-category">{event.category || 'General'}</span>
              {event.status === 'cancelled' && (
                <span className="badge badge-danger">Event Cancelled</span>
              )}
            </div>
          </div>

          <h1 className="event-details-title">{event.name}</h1>

          <div className="event-details-meta-grid">
            <div className="meta-box">
              <Calendar size={18} />
              <div>
                <span className="meta-label">Date & Time</span>
                <strong>
                  {formatEventDate(event.event_date)} • {formatEventTime(event.event_date)}
                </strong>
              </div>
            </div>
            <div className="meta-box">
              <MapPin size={18} />
              <div>
                <span className="meta-label">Venue</span>
                <strong>{event.venue}</strong>
              </div>
            </div>
            <div className="meta-box">
              <User size={18} />
              <div>
                <span className="meta-label">Organiser</span>
                <strong>{event.organiser_name}</strong>
              </div>
            </div>
          </div>

          <div className="detail-card">
            <h2>About this event</h2>
            <p className="event-full-desc">
              {event.description ||
                'No additional description provided by the organiser.'}
            </p>
          </div>
        </div>

        <aside className="event-details-sidebar">
          <div className="inventory-card">
            <div className="inventory-header">
              <h2>Live Seat Inventory</h2>
              <Users size={18} />
            </div>

            <div className="inventory-stats">
              <div className="inv-stat available">
                <span className="inv-num">{event.available_seats}</span>
                <span className="inv-lbl">Available</span>
              </div>
              <div className="inv-stat held">
                <span className="inv-num">{event.active_holds}</span>
                <span className="inv-lbl">On Hold</span>
              </div>
              <div className="inv-stat booked">
                <span className="inv-num">{event.confirmed_bookings}</span>
                <span className="inv-lbl">Confirmed</span>
              </div>
            </div>

            <div className="inventory-formula">
              <span>Total Capacity:</span>
              <strong>{event.capacity} seats</strong>
            </div>

            <p className="inventory-note">
              <ShieldCheck size={15} />
              Exact seats are locked for 2 minutes when reserved so nobody can double-book your
              spots.
            </p>

            {isUnavailable ? (
              <button type="button" className="btn btn-primary btn-block" disabled>
                {event.status === 'cancelled' ? 'Event Cancelled' : 'Sold Out'}
              </button>
            ) : (
              <Link to={`/events/${event.id}/seats`} className="btn btn-primary btn-block">
                Choose Your Seats <ArrowRight size={16} />
              </Link>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
