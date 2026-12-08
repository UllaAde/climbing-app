import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { events, favorites } from '../api';
import EventCard from '../components/EventCard';
import AccountProfile from '../components/AccountProfile';

export default function Account({ user, setUser }) {
  const navigate = useNavigate();
  const onSessionExpired = useCallback(() => {
    setUser(null);
    navigate('/login', { replace: true, state: { sessionExpired: true } });
  }, [navigate, setUser]);

  if (user === undefined) return <p role="status">Checking your session…</p>;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <div className="account" key={user.id}>
      <AccountProfile email={user.email} onSessionExpired={onSessionExpired} />
      <Favorites onSessionExpired={onSessionExpired} />
    </div>
  );
}

function Favorites({ onSessionExpired }) {
  const [saved, setSaved] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([favorites.list(), events.list()])
      .then(([items, areas]) => {
        if (!active) return;
        setSaved(items);
        setCatalog(areas);
      })
      .catch(failure => {
        if (!active) return;
        if (failure.status === 401) onSessionExpired();
        else setError('Could not load your favorites and the catalog.');
      });
    return () => { active = false; };
  }, [retry, onSessionExpired]);

  const savedIds = new Set(saved?.map(area => area.id));
  const available = catalog?.filter(area => !savedIds.has(area.id)) ?? [];
  const visible = saved?.filter(area =>
    [area.title, area.country, area.region, area.location].some(value =>
      value?.toLowerCase().includes(search.trim().toLowerCase())
    )
  ) ?? [];

  async function update(area, remove = false) {
    if (!area || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (remove) {
        await favorites.remove(area.id);
        setSaved(items => items.filter(item => item.id !== area.id));
        setNotice(`Removed ${area.title} from favorites.`);
      } else {
        await favorites.add(area.id);
        setSaved(items => [...items, area]);
        setSelected('');
        setNotice(`Saved ${area.title} to favorites.`);
      }
    } catch (failure) {
      if (failure.status === 401) onSessionExpired();
      else setError(`Could not update favorites for ${area.title}. Try again.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <div className="account__heading">
        <h2>Favorites{saved && ` (${saved.length})`}</h2>
        <Link to="/">Browse catalog</Link>
      </div>
      {error && <p role="alert">{error}</p>}
      <p role="status" hidden={!notice}>{notice}</p>

      {saved === null ? (
        error ? <button className="filter-btn" onClick={() => {
          setError('');
          setRetry(attempt => attempt + 1);
        }}>Try again</button> : <p role="status">Loading favorites…</p>
      ) : (
        <>
          <form className="account__controls" onSubmit={event => {
            event.preventDefault();
            update(available.find(area => String(area.id) === selected));
          }}>
            <label>
              Add a climbing area
              <select value={selected} onChange={event => setSelected(event.target.value)} disabled={busy || !available.length}>
                <option value="">{available.length ? 'Choose an area' : 'No areas available to add'}</option>
                {available.map(area => <option key={area.id} value={area.id}>{area.title}</option>)}
              </select>
            </label>
            <button type="submit" className="filter-btn" disabled={busy || !selected}>Save to favorites</button>
          </form>

          {saved.length > 0 && (
            <label className="account__search">
              Search favorites by name or location
              <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
            </label>
          )}

          {visible.length ? (
            <div className="grid">
              {visible.map(area => (
                <div key={area.id} className="account__favorite">
                  <EventCard event={area} />
                  <button type="button" className="filter-btn" disabled={busy}
                    aria-label={`Remove ${area.title} from favorites`} onClick={() => update(area, true)}>
                    Remove from favorites
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p>{saved.length ? 'No favorites match your search.' : 'No favorites yet. Choose a climbing area to get started.'}</p>
          )}
        </>
      )}
    </section>
  );
}
