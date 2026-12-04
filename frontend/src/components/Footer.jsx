import { Link } from 'react-router-dom';
import BrandLogo from './BrandLogo';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <BrandLogo size={30} showTagline />
          <p className="footer-desc">
            Zero-oversell event ticketing backed by PostgreSQL row-level seat locking,
            2-minute temporary holds, and idempotent booking confirmation.
          </p>
        </div>

        <div className="footer-links">
          <div>
            <h4>Discover</h4>
            <Link to="/events">Browse Events</Link>
            <Link to="/my-bookings">My Bookings</Link>
          </div>
          <div>
            <h4>Organisers</h4>
            <Link to="/organiser/dashboard">Organiser Dashboard</Link>
            <Link to="/organiser/events/new">Create Event</Link>
          </div>
          <div>
            <h4>Account</h4>
            <Link to="/login">Sign In</Link>
            <Link to="/register">Create Account</Link>
          </div>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} EventHub. All rights reserved.</span>
        <span>Exact Seat-Level Locking • 2-Minute Hold Guarantee</span>
      </div>
    </footer>
  );
}
