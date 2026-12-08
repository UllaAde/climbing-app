import { useState, useEffect } from 'react';
import { events } from '../api';
import EventCard from '../components/EventCard';

export default function Home() {
  const [list, setList] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState('all');
  const [sortBy, setSortBy] = useState('routes');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    events.list()
      .then(setList)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  // Filter by type + search + size
  let filtered = list.filter(e => {
    if (filter !== 'all' && e.type !== filter) return false;

    if (search && !e.title.toLowerCase().includes(search.toLowerCase())) return false;

    if (difficulty !== 'all') {
      const match = e.description?.match(/with (\d+) routes/);
      const routes = match ? parseInt(match[1]) : 0;
      if (difficulty === 'easy' && routes > 5) return false;
      if (difficulty === 'medium' && (routes < 5 || routes > 20)) return false;
      if (difficulty === 'hard' && routes < 20) return false;
    }

    return true;
  });

  // Sort
  filtered = [...filtered].sort((a, b) => {
    if (sortBy === 'name') return a.title.localeCompare(b.title);
    if (sortBy === 'routes') return (b.routes_count || 0) - (a.routes_count || 0);
    return 0;
  });

  const filters = [
    { key: 'all', label: 'All', count: list.length },
    { key: 'climbing_area', label: 'Areas', count: list.filter(e => e.type === 'climbing_area').length },
  ];

  const sizes = [
    { key: 'all', label: 'All sizes' },
    { key: 'easy', label: 'Small (≤5 routes)' },
    { key: 'medium', label: 'Medium (5–20)' },
    { key: 'hard', label: 'Large (20+)' },
  ];

  return (
    <main className="home">
      <section className="hero">
        <div className="hero-content">
          <h1>Find your next crag.</h1>
          <p>Browse climbing areas, compare route counts, and check the forecast before you go.</p>
          <a className="hero-link" href="#catalog">Browse climbing areas <span aria-hidden="true">?</span></a>
        </div>
        <img src="/home-photo.jpg" className="hero-photo" alt="" fetchPriority="high" />
      </section>

      <section className="catalog" id="catalog">
        <header className="catalog-header">
          <h2>Climbing areas</h2>
          {!loading && <p>{filtered.length} of {list.length} areas</p>}
        </header>

        <div className="search-bar">
          <svg className="search-bar__icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
            <line x1="16" y1="16" x2="21" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            type="text"
            placeholder="Search by area name"
            aria-label="Search by area name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="search-bar__input"
          />
          {search && (
            <button
              className="search-bar__clear"
              onClick={() => setSearch('')}
              aria-label="Clear search"
            >
              ✕
            </button>
          )}
        </div>

        <div className="filters">
          {filters.map(f => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`filter-btn ${filter === f.key ? 'active' : ''}`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="filters filters--difficulty">
          {sizes.map(s => (
            <button
              key={s.key}
              onClick={() => setDifficulty(s.key)}
              className={`filter-btn filter-btn--small ${difficulty === s.key ? 'active' : ''}`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="sort-bar">
          <label className="sort-bar__label" htmlFor="catalog-sort">Sort by:</label>
          <select
            id="catalog-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="sort-bar__select"
          >
            <option value="routes">Most routes</option>
            <option value="name">Name (A–Z)</option>
          </select>
        </div>

        {loading ? (
          <div className="skeleton-grid">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton-card" />
            ))}
          </div>
        ) : (
          <div className="grid">
            {filtered.map(e => <EventCard key={e.id} event={e} />)}
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <p className="empty">No climbing areas match your filters.</p>
        )}
      </section>
    </main>
  );
}