import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, X, Ticket, CalendarPlus, LayoutDashboard, LogOut, User } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function Navbar() {
  const { user, isAuthenticated, isOrganiser, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    toast.info('You have been signed out.');
    navigate('/');
  };

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="navbar-wrapper">
      <nav className="navbar container" aria-label="Primary navigation">
        <Link to="/" className="navbar-brand-link" onClick={closeMenu}>
          <BrandLogo size={34} />
        </Link>

        <button
          type="button"
          className="navbar-toggle"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label="Toggle navigation menu"
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>

        <div className={`navbar-links ${menuOpen ? 'open' : ''}`}>
          <NavLink to="/events" className="nav-link" onClick={closeMenu}>
            Browse Events
          </NavLink>

          {isAuthenticated && (
            <NavLink to="/my-bookings" className="nav-link" onClick={closeMenu}>
              <Ticket size={16} />
              My Bookings
            </NavLink>
          )}

          {isOrganiser && (
            <>
              <NavLink to="/organiser/dashboard" className="nav-link" onClick={closeMenu}>
                <LayoutDashboard size={16} />
                Organiser Hub
              </NavLink>
              <NavLink to="/organiser/events/new" className="nav-link nav-highlight" onClick={closeMenu}>
                <CalendarPlus size={16} />
                Create Event
              </NavLink>
            </>
          )}

          <div className="navbar-auth">
            {isAuthenticated ? (
              <>
                <span className="user-pill" title={user.email}>
                  <User size={14} />
                  <span>{user.name}</span>
                  <span className={`role-badge role-${user.role}`}>{user.role}</span>
                </span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>
                  <LogOut size={15} />
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost btn-sm" onClick={closeMenu}>
                  Log in
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm" onClick={closeMenu}>
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>
    </header>
  );
}
