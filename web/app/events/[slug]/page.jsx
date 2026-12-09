import { notFound } from 'next/navigation';
import Link from 'next/link';
import BackButton from './BackButton';
import styles from './detail.module.css';

async function getEvent(slug) {
  try {
    const res = await fetch(`http://127.0.0.1:8000/api/events/${slug}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

function distanceInKilometers(from, to) {
  const radians = Math.PI / 180;
  const latitudeDelta = (to.lat - from.lat) * radians;
  const longitudeDelta = (to.lng - from.lng) * radians;
  const angle = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(from.lat * radians) * Math.cos(to.lat * radians)
    * Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, angle)));
}

async function getNearbyAreas(event) {
  try {
    const response = await fetch('http://127.0.0.1:8000/api/events', { cache: 'no-store' });
    if (!response.ok) return [];
    const areas = await response.json();
    return areas
      .filter(area => area.slug !== event.slug && Number.isFinite(area.lat) && Number.isFinite(area.lng))
      .map(area => ({ ...area, distance: distanceInKilometers(event, area) }))
      .filter(area => area.distance <= 100)
      .sort((a, b) => a.distance - b.distance || a.title.localeCompare(b.title))
      .slice(0, 4);
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }) {
  const event = await getEvent(params.slug);
  if (!event) return { title: 'Not found' };

  return {
    title: `${event.title} — Climbing Catalog`,
    description: event.description?.slice(0, 160) || 'Climbing area details',
  };
}

export default async function EventPage({ params }) {
  const event = await getEvent(params.slug);
  if (!event) notFound();

  const typeLabel = event.type === 'climbing_area' ? 'Climbing area' : 'Crag';
  const location = [...new Set([event.location, event.region, event.country].filter(Boolean))].join(' \u00b7 ');
  const hasCoords = Number.isFinite(event.lat) && Number.isFinite(event.lng);
  const nearbyAreas = hasCoords ? await getNearbyAreas(event) : [];
  const routes = event.routes_count == null
    ? 'Unavailable'
    : new Intl.NumberFormat('en').format(event.routes_count);

  return (
    <main className={styles.guide}>
      <BackButton className={styles.back} />

      <article className={styles.area}>
        <header className={styles.heading}>
          <p className={styles.type}>{typeLabel}</p>
          <h1>{event.title}</h1>
          {location && <p className={styles.location}>{location}</p>}
        </header>

        <dl className={styles.facts}>
          <div>
            <dt>Routes listed</dt>
            <dd>{routes}</dd>
          </div>
          {hasCoords && (
            <div>
              <dt>Coordinates</dt>
              <dd>{event.lat.toFixed(4)}, {event.lng.toFixed(4)}</dd>
            </div>
          )}
        </dl>

        <p className={styles.emergencyLink}><Link href="/emergency">Emergency services and safety guide</Link></p>

        {event.description && <p className={styles.description}>{event.description}</p>}

        {hasCoords && (
          <section className={styles.mapSection}>
            <header className={styles.sectionHeading}>
              <h2>Area map</h2>
              <a href={`https://www.openstreetmap.org/?mlat=${event.lat}&mlon=${event.lng}#map=13/${event.lat}/${event.lng}`}>
                Open in OpenStreetMap
              </a>
            </header>
            <iframe
              className={styles.map}
              title={`Map of ${event.title}`}
              loading="lazy"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${event.lng - 0.05}%2C${event.lat - 0.05}%2C${event.lng + 0.05}%2C${event.lat + 0.05}&layer=mapnik&marker=${event.lat}%2C${event.lng}`}
            />
          </section>
        )}
      </article>

      {nearbyAreas.length > 0 && (
        <section className={styles.nearby}>
          <h2>Nearby climbing areas</h2>
          <p>Distances are measured in a straight line.</p>
          <ul>
            {nearbyAreas.map(area => (
              <li key={area.slug}>
                <Link href={`/events/${area.slug}`}>{area.title}</Link>
                <span>{area.distance < 1 ? 'Less than 1 km' : `${Math.round(area.distance)} km`}</span>
                {area.routes_count != null && (
                  <span>{new Intl.NumberFormat('en').format(area.routes_count)} {area.routes_count === 1 ? 'route listed' : 'routes listed'}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'TouristAttraction',
            name: event.title,
            description: event.description,
            geo: hasCoords ? {
              '@type': 'GeoCoordinates',
              latitude: event.lat,
              longitude: event.lng,
            } : undefined,
          }).replace(/</g, '\\u003c'),
        }}
      />
    </main>
  );
}
