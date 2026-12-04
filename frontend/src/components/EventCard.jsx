import { Link } from 'react-router-dom';
import { Calendar, MapPin, Users, ArrowRight } from 'lucide-react';

const FALLBACK_GRADIENTS = [
  'linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #ec4899 100%)',
  'linear-gradient(135deg, #0f172a 0%, #334155 50%, #4f46e5 100%)',
  'linear-gradient(135deg, #be123c 0%, #e11d48 50%, #f59e0b 100%)',
  'linear-gradient(135deg, #0d9488 0%, #0284c7 60%, #4f46e5 100%)',
];

export function formatEventDate(isoString) {
  const d = new Date(isoString);
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatEventTime(isoString) {
  const d = new Date(isoString);
  return d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function EventCard({ event, index = 0 }) {
  const available = Number(event.available_seats ?? 0);
  const capacity = Number(event.capacity ?? 1);
  const pctAvailable = Math.max(0, Math.min(100, Math.round((available / capacity) * 100)));
  const isSoldOut = available <= 0;
  const isLow = available > 0 && pctAvailable <= 20;

  return (
    <article className="event-card">
      <div
        className="event-card-media"
        style={{
          backgroundImage: event.image_url
            ? `url(${event.image_url})`
            : FALLBACK_GRADIENTS[index % FALLBACK_GRADIENTS.length],
        }}
      >
        <div className="event-card-badges">
          <span className="badge badge-category">{event.category || 'General'}</span>
          {event.status === 'cancelled' ? (
            <span className="badge badge-danger">Cancelled</span>
          ) : isSoldOut ? (
            <span className="badge badge-danger">Sold Out</span>
          ) : isLow ? (
            <span className="badge badge-warning">Only {available} left</span>
          ) : (
            <span className="badge badge-success">{available} seats open</span>
          )}
        </div>
      </div>

      <div className="event-card-body">
        <div className="event-meta-row">
          <span className="meta-chip">
            <Calendar size={14} />
            {formatEventDate(event.event_date)} • {formatEventTime(event.event_date)}
          </span>
        </div>

        <h3 className="event-card-title">{event.name}</h3>
        <p className="event-card-desc">
          {event.description || 'Live curated experience with reserved seating.'}
        </p>

        <div className="event-card-venue">
          <MapPin size={14} />
          <span>{event.venue}</span>
        </div>

        <div className="availability-meter">
          <div className="availability-labels">
            <span>
              <Users size={13} /> {available} of {capacity} seats available
            </span>
            <span>{pctAvailable}% open</span>
          </div>
          <div className="progress-track">
            <div
              className={`progress-fill ${isSoldOut ? 'sold-out' : isLow ? 'low' : ''}`}
              style={{ width: `${100 - pctAvailable}%` }}
            />
          </div>
        </div>

        <div className="event-card-actions">
          <Link to={`/events/${event.id}`} className="btn btn-secondary btn-sm">
            View Details
          </Link>
          <Link
            to={`/events/${event.id}/seats`}
            className={`btn btn-primary btn-sm ${isSoldOut || event.status === 'cancelled' ? 'disabled-link' : ''}`}
            aria-disabled={isSoldOut || event.status === 'cancelled'}
          >
            Select Seats <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </article>
  );
}
