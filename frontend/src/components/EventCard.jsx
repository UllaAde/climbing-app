import { useId } from 'react';

const routeCount = new Intl.NumberFormat('en');

export default function EventCard({ event }) {
  const titleId = useId();
  const typeLabel = event.type === 'climbing_area' ? 'Climbing area' : 'Crag';
  const location = [...new Set([event.location, event.region, event.country].filter(Boolean))].join(' · ');
  const hasCoordinates = Number.isFinite(event.lat) && Number.isFinite(event.lng);
  const position = hasCoordinates
    ? `${Math.abs(event.lat).toFixed(2)}° ${event.lat < 0 ? 'S' : 'N'}, ${Math.abs(event.lng).toFixed(2)}° ${event.lng < 0 ? 'W' : 'E'}`
    : '';
  const count = event.routes_count;

  return (
    <a
      href={`http://localhost:3000/events/${event.slug}`}
      className="card"
      aria-labelledby={titleId}
    >
      <div className="card__body">
        <p className="card__type">{typeLabel}</p>
        <h3 id={titleId} className="card__title">{event.title}</h3>
        <p className="card__location">{location || position || 'Location unavailable'}</p>
      </div>
      <div className="card__footer">
        <p className="card__routes">
          {count == null ? 'Route count unavailable' : (
            <>
              <strong>{routeCount.format(count)}</strong> {count === 1 ? 'route listed' : 'routes listed'}
            </>
          )}
        </p>
        <span className="card__details" aria-hidden="true">Details <span>&rarr;</span></span>
      </div>
    </a>
  );
}
