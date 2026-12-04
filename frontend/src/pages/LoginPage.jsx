import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function LoginPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from;

  const [form, setForm] = useState({ email: '', password: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(form);
      toast.success(`Welcome back, ${user.name}!`);
      if (redirectTo) {
        navigate(redirectTo, { replace: true });
      } else {
        navigate(user.role === 'organiser' ? '/organiser/dashboard' : '/events', {
          replace: true,
        });
      }
    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page container">
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-icon-wrap">
            <LogIn size={22} />
          </div>
          <h1>Sign in to EventHub</h1>
          <p>Access your active holds, confirmed tickets, or organiser tools.</p>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="form-group">
            <label htmlFor="login-email">Email Address</label>
            <input
              id="login-email"
              type="email"
              required
              placeholder="you@example.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              required
              placeholder="Enter your password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="demo-hint">
          <strong>Seeded Demo Accounts (if seed script was run):</strong>
          <div className="demo-buttons">
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() =>
                setForm({ email: 'alex@eventhub.io', password: 'User123!' })
              }
            >
              Fill Attendee Demo
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() =>
                setForm({ email: 'organiser@eventhub.io', password: 'Organiser123!' })
              }
            >
              Fill Organiser Demo
            </button>
          </div>
        </div>

        <p className="auth-footer">
          New to EventHub? <Link to="/register">Create an account</Link>
        </p>
      </div>
    </div>
  );
}
