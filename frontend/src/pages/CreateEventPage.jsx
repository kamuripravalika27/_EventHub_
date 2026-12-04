import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarPlus, Save } from 'lucide-react';
import { eventsApi } from '../services/api';
import { useToast } from '../context/ToastContext';

const PRESET_IMAGES = [
  {
    label: 'Concert Stage',
    url: 'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1200&q=80',
  },
  {
    label: 'Tech Conference',
    url: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
  },
  {
    label: 'Theater Hall',
    url: 'https://images.unsplash.com/photo-1585699324551-f6c309eedeca?auto=format&fit=crop&w=1200&q=80',
  },
];

function toLocalDatetimeValue(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  const offsetMs = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
}

export default function CreateEventPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { toast } = useToast();

  const [form, setForm] = useState({
    name: '',
    description: '',
    event_date: '',
    venue: '',
    capacity: 40,
    category: 'Music',
    image_url: PRESET_IMAGES[0].url,
  });
  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isEdit) return;
    eventsApi
      .getById(id)
      .then((res) => {
        const ev = res.data.event;
        setForm({
          name: ev.name || '',
          description: ev.description || '',
          event_date: toLocalDatetimeValue(ev.event_date),
          venue: ev.venue || '',
          capacity: ev.capacity || 40,
          category: ev.category || 'General',
          image_url: ev.image_url || '',
        });
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [id, isEdit, toast]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        event_date: new Date(form.event_date).toISOString(),
        capacity: Number(form.capacity),
      };
      if (isEdit) {
        await eventsApi.update(id, payload);
        toast.success('Event updated successfully!');
      } else {
        await eventsApi.create(payload);
        toast.success('Event created with exact seat inventory!');
      }
      navigate('/organiser/dashboard');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="container page-loading">
        <div className="spinner" />
        <p>Loading event details...</p>
      </div>
    );
  }

  const rowsCount = Math.ceil((Number(form.capacity) || 0) / 10);

  return (
    <div className="container page-section">
      <div className="breadcrumb-row">
        <Link to="/organiser/dashboard" className="back-link">
          <ArrowLeft size={16} /> Back to Organiser Dashboard
        </Link>
      </div>

      <div className="form-card">
        <div className="auth-header">
          <div className="auth-icon-wrap">
            {isEdit ? <Save size={22} /> : <CalendarPlus size={22} />}
          </div>
          <h1>{isEdit ? 'Edit Event' : 'Create New Event'}</h1>
          <p>
            EventHub automatically generates numbered venue seats (10 seats per row) for exact
            seat-level reservations.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="event-form">
          <div className="form-grid-2">
            <div className="form-group">
              <label htmlFor="ev-name">Event Name</label>
              <input
                id="ev-name"
                type="text"
                required
                placeholder="e.g. Neon Symphony Live"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label htmlFor="ev-category">Category</label>
              <select
                id="ev-category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option value="Music">Music</option>
                <option value="Tech">Tech</option>
                <option value="Comedy">Comedy</option>
                <option value="Design">Design</option>
                <option value="Sports">Sports</option>
                <option value="General">General</option>
              </select>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label htmlFor="ev-date">Event Date & Time</label>
              <input
                id="ev-date"
                type="datetime-local"
                required
                value={form.event_date}
                onChange={(e) => setForm({ ...form, event_date: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label htmlFor="ev-capacity">Total Seat Capacity (1 – 5000)</label>
              <input
                id="ev-capacity"
                type="number"
                required
                min={1}
                max={5000}
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: e.target.value })}
              />
              <small className="field-hint">
                Generates {rowsCount} row(s) (A1 to{' '}
                {rowsCount > 0 ? `Row ${rowsCount}` : 'A1'}).
              </small>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="ev-venue">Venue / Location</label>
            <input
              id="ev-venue"
              type="text"
              required
              placeholder="Grand Symphony Hall, San Francisco"
              value={form.venue}
              onChange={(e) => setForm({ ...form, venue: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label htmlFor="ev-desc">Description</label>
            <textarea
              id="ev-desc"
              rows={4}
              placeholder="Describe the experience, lineup, or agenda..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label htmlFor="ev-image">Cover Image URL (Optional)</label>
            <input
              id="ev-image"
              type="url"
              placeholder="https://..."
              value={form.image_url}
              onChange={(e) => setForm({ ...form, image_url: e.target.value })}
            />
            <div className="preset-images">
              {PRESET_IMAGES.map((img) => (
                <button
                  key={img.label}
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => setForm({ ...form, image_url: img.url })}
                >
                  Use {img.label}
                </button>
              ))}
            </div>
          </div>

          <div className="form-actions">
            <Link to="/organiser/dashboard" className="btn btn-secondary">
              Cancel
            </Link>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting
                ? isEdit
                  ? 'Saving Changes...'
                  : 'Publishing Event...'
                : isEdit
                  ? 'Save Changes'
                  : 'Publish Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
