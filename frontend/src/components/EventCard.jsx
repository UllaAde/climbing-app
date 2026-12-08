export default function EventCard({ event }) {
  const isArea = event.type === 'climbing_area';
  const typeLabel = isArea ? 'Climbing Area' : 'Crag';
  const typeColor = isArea ? 'var(--accent)' : '#8b92a5';

  const location = [event.country, event.region, event.location]
    .filter(Boolean)
    .join(' · ');

  return (
    <a
      href={`http://localhost:3000/events/${event.slug}`}
      className="card"
      style={{ '--card-accent': typeColor }}
    >
      <div className="card__top">
        <span className="card__type">{typeLabel}</span>
        <span className="card__arrow" aria-hidden="true">→</span>
      </div>

      <h3 className="card__title">{event.title}</h3>

      {location && (
        <p className="card__location">
          <span className="card__location-icon" aria-hidden="true">◉</span>
          {location}
        </p>
      )}

      <div className="card__meta">
        {event.routes_count != null && (
          <div className="card__meta-item">
            <span className="card__meta-value">{event.routes_count}</span>
            <span className="card__meta-label">routes</span>
          </div>
        )}
        {event.lat && event.lng && (
          <div className="card__meta-item">
            <span className="card__meta-value">
              {Number(event.lat).toFixed(2)}, {Number(event.lng).toFixed(2)}
            </span>
            <span className="card__meta-label">coordinates</span>
          </div>
        )}
      </div>
    </a>
  );
}