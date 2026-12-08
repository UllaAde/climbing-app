import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { auth } from '../api';

export default function Header({ user, setUser }) {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  async function logout() {
    await auth.logout();
    setUser(null);
    closeMenu();
    navigate('/');
  }

  return (
    <header className="header">
      <Link to="/" className="logo" onClick={closeMenu}>
        <svg className="logo__icon" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path
            d="M2 26 L11 10 L16 18 L21 6 L30 26 Z"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
        <span className="logo__text">SUMMIT</span>
      </Link>
      <button
        type="button"
        className="header__toggle"
        aria-expanded={menuOpen}
        aria-controls="main-nav"
        onClick={() => setMenuOpen(open => !open)}
      >
        {menuOpen ? 'Close menu' : 'Menu'}
      </button>
      <nav id="main-nav" className={menuOpen ? 'header__nav--open' : undefined} aria-label="Main navigation">
        <NavLink to="/" end onClick={closeMenu}>Catalog</NavLink>
        <NavLink to="/weather" onClick={closeMenu}>Weather</NavLink>
        <a href="/emergency" onClick={closeMenu}>Emergency</a>
        {user ? (
          <>
            <NavLink to="/forum" onClick={closeMenu}>Forum</NavLink>
            <NavLink to="/account" onClick={closeMenu}>Account</NavLink>
            <button onClick={logout}>Log out</button>
          </>
        ) : (
          <NavLink to="/login" onClick={closeMenu}>Log in</NavLink>
        )}
      </nav>
    </header>
  );
}
