import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Calendar, RotateCcw, Link2 } from 'lucide-react';
import { eventsApi, getCustomApiUrl, setCustomApiUrl } from '../services/api';
import EventCard from '../components/EventCard';
import { useToast } from '../context/ToastContext';

const CATEGORIES = ['All', 'Music', 'Tech', 'Comedy', 'Design', 'Sports', 'General'];

export default function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [date, setDate] = useState(searchParams.get('date') || '');
  const [category, setCategory] = useState(searchParams.get('category') || 'All');
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [backendUrlInput, setBackendUrlInput] = useState(() => getCustomApiUrl());

  const fetchEvents = useCallback(
    async (filters) => {
      setLoading(true);
      setError('');
      try {
        const res = await eventsApi.list(filters);
        setEvents(res.data.events || []);
      } catch (err) {
        setError(err.message);
        toast.error(err.message);
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    fetchEvents({ search, date, category });
  }, [fetchEvents, search, date, category]);

  const applyFilters = (e) => {
    e.preventDefault();
    const next = {};
    if (search.trim()) next.search = search.trim();
    if (date) next.date = date;
    if (category && category !== 'All') next.category = category;
    setSearchParams(next);
  };

  const resetFilters = () => {
    setSearch('');
    setDate('');
    setCategory('All');
    setSearchParams({});
  };

  const handleSaveBackendUrl = (e) => {
    e.preventDefault();
    try {
      const saved = setCustomApiUrl(backendUrlInput);
      toast.success(
        saved ? `Connected to backend: ${saved}` : 'Cleared custom backend URL.'
      );
      fetchEvents({ search, date, category });
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="container page-section">
      <div className="page-header-row">
        <div>
          <h1>Browse Events</h1>
          <p>Check live seat availability and reserve your exact seats in seconds.</p>
        </div>
      </div>

      <form className="filter-bar" onSubmit={applyFilters}>
        <div className="filter-input-group grow">
          <Search size={17} />
          <input
            type="text"
            placeholder="Search by event name, description, or venue..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search events by name"
          />
        </div>

        <div className="filter-input-group">
          <Calendar size={17} />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Filter events by date"
          />
        </div>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={resetFilters}
          title="Clear filters"
        >
          <RotateCcw size={15} />
          Reset
        </button>
      </form>

      <div className="category-chips" role="tablist" aria-label="Event categories">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`chip ${category === cat ? 'active' : ''}`}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="page-loading">
          <div className="spinner" />
          <p>Loading live seat availability...</p>
        </div>
      ) : error ? (
        <div className="empty-card">
          <h3>Unable to load events</h3>
          <p>{error}</p>
          <form
            onSubmit={handleSaveBackendUrl}
            style={{
              display: 'flex',
              gap: '0.5rem',
              justifyContent: 'center',
              flexWrap: 'wrap',
              maxWidth: '520px',
              margin: '0 auto 1rem',
            }}
          >
            <input
              type="url"
              placeholder="https://your-backend.onrender.com"
              value={backendUrlInput}
              onChange={(e) => setBackendUrlInput(e.target.value)}
              style={{
                flex: '1 1 260px',
                padding: '0.55rem 0.85rem',
                border: '1px solid var(--border-strong)',
                borderRadius: 'var(--radius-sm)',
              }}
              aria-label="Backend API URL"
            />
            <button type="submit" className="btn btn-secondary btn-sm">
              <Link2 size={14} /> Connect Backend
            </button>
          </form>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => fetchEvents({ search, date, category })}
          >
            Try Again
          </button>
        </div>
      ) : events.length === 0 ? (
        <div className="empty-card">
          <h3>No matching events found</h3>
          <p>Try adjusting your search query, date filter, or category.</p>
          <button type="button" className="btn btn-secondary" onClick={resetFilters}>
            Show All Events
          </button>
        </div>
      ) : (
        <div className="events-grid">
          {events.map((ev, idx) => (
            <EventCard key={ev.id} event={ev} index={idx} />
          ))}
        </div>
      )}
    </div>
  );
}
