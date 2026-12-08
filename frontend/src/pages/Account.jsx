import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { favorites } from '../api';

export default function Account({ user }) {
  const [favs, setFavs] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) { navigate('/login'); return; }
    favorites.list().then(setFavs);
  }, [user]);

  if (!user) return null;

  return (
    <div>
      <h1 className="page-title">👤 Account</h1>
      <p className="page-subtitle">{user.email}</p>

      <h2 className="page-subtitle">Favorites</h2>

      {favs.length === 0 ? (
        <p className="empty">No favorites yet. Add some from the catalog.</p>
      ) : (
        <div className="favorites-list">
          {favs.map(f => (
            <div key={f.id} className="favorite-item">{f.title}</div>
          ))}
        </div>
      )}
    </div>
  );
}