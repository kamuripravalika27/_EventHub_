import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, ShieldCheck, Clock, Sparkles, ArrowRight, CheckCircle2 } from 'lucide-react';
import { eventsApi } from '../services/api';
import EventCard from '../components/EventCard';
import { useAuth } from '../context/AuthContext';

export default function HomePage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();
  const { isOrganiser } = useAuth();

  useEffect(() => {
    eventsApi
      .list()
      .then((res) => setEvents((res.data.events || []).slice(0, 6)))
      .catch(() => setEvents([]))
      .finally(() => setLoading(false));
  }, []);

  const handleHeroSearch = (e) => {
    e.preventDefault();
    navigate(`/events${searchTerm.trim() ? `?search=${encodeURIComponent(searchTerm.trim())}` : ''}`);
  };

  return (
    <div className="home-page">
      <section className="hero-section">
        <div className="hero-bg-glow" aria-hidden="true" />
        <div className="container hero-inner">
          <div className="hero-pill">
            <Sparkles size={14} />
            <span>Real-time Exact Seat Locking • Zero Overselling</span>
          </div>
          <h1 className="hero-title">
            Discover Events.
            <br />
            <span className="hero-gradient-text">Reserve Your Seat.</span>
          </h1>
          <p className="hero-subtitle">
            Explore live concerts, conferences, and intimate showcases. Pick your exact seats
            on an interactive venue map with an instant 2-minute lock guarantee.
          </p>

          <form className="hero-search-form" onSubmit={handleHeroSearch}>
            <div className="hero-search-input-wrap">
              <Search size={18} />
              <input
                type="text"
                placeholder="Search events, venues, or cities..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Search events"
              />
            </div>
            <button type="submit" className="btn btn-primary btn-lg">
              Find Events
            </button>
          </form>

          <div className="hero-actions-secondary">
            <Link to="/events" className="hero-link">
              Explore all upcoming events <ArrowRight size={15} />
            </Link>
            {isOrganiser ? (
              <Link to="/organiser/events/new" className="hero-link">
                Host an event <ArrowRight size={15} />
              </Link>
            ) : (
              <Link to="/register" className="hero-link">
                Register as Attendee or Organiser <ArrowRight size={15} />
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="guarantees-strip">
        <div className="container guarantees-grid">
          <div className="guarantee-card">
            <div className="guarantee-icon indigo">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h3>Exact Seat Concurrency</h3>
              <p>
                PostgreSQL row-level locking ensures two buyers can never claim the same seat at the
                same moment.
              </p>
            </div>
          </div>
          <div className="guarantee-card">
            <div className="guarantee-icon coral">
              <Clock size={22} />
            </div>
            <div>
              <h3>2-Minute Hold Timer</h3>
              <p>
                Selected seats stay exclusively yours for 120 seconds and automatically release if
                not confirmed.
              </p>
            </div>
          </div>
          <div className="guarantee-card">
            <div className="guarantee-icon emerald">
              <CheckCircle2 size={22} />
            </div>
            <div>
              <h3>Idempotent Checkout</h3>
              <p>
                Every confirmation uses a unique idempotency key so retries never create duplicate
                bookings.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section container">
        <div className="section-header">
          <div>
            <h2>Upcoming Featured Events</h2>
            <p>Live seat availability synced directly from PostgreSQL inventory.</p>
          </div>
          <Link to="/events" className="btn btn-secondary btn-sm">
            View All Events <ArrowRight size={15} />
          </Link>
        </div>

        {loading ? (
          <div className="page-loading">
            <div className="spinner" />
            <p>Loading upcoming events...</p>
          </div>
        ) : events.length === 0 ? (
          <div className="empty-card">
            <h3>No events published yet</h3>
            <p>Sign up as an organiser to create the first live event on EventHub.</p>
            <Link to="/register" className="btn btn-primary">
              Get Started
            </Link>
          </div>
        ) : (
          <div className="events-grid">
            {events.map((ev, idx) => (
              <EventCard key={ev.id} event={ev} index={idx} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
