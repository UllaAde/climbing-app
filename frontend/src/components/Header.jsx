import { Link, NavLink, useNavigate } from 'react-router-dom';
import { auth } from '../api';

export default function Header({ user, setUser }) {
  const navigate = useNavigate();
  async function logout() {
    await auth.logout();
    setUser(null);
    navigate('/');
  }

  return (
    <header className="header">
      <Link to="/" className="logo">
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
      <nav aria-label="Main navigation">
        <NavLink to="/" end>Catalog</NavLink>
        <NavLink to="/weather">Weather</NavLink>
        {user ? (
          <>
            <NavLink to="/account">Account</NavLink>
            <button onClick={logout}>Log out</button>
          </>
        ) : (
          <NavLink to="/login">Log in</NavLink>
        )}
      </nav>
    </header>
  );
}