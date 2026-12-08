import { notFound } from 'next/navigation';
import BackButton from './BackButton';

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

  const isArea = event.type === 'climbing_area';
  const locationParts = [event.country, event.region, event.location].filter(Boolean);
  const locationLine = locationParts.length > 0 ? locationParts.join(' → ') : null;
  const hasCoords = event.lat && event.lng;

  return (
    <main style={{ maxWidth: '900px', margin: '0 auto', padding: '3rem 2rem' }}>
      <BackButton />

      <article style={{
        marginTop: '2rem',
        background: '#1a1d27',
        border: '1px solid #2a2f3d',
        borderRadius: '20px',
        padding: '2.5rem',
        position: 'relative',
        overflow: 'hidden',
      }}>
        <div style={{
          position: 'absolute',
          top: 0, left: 0, right: 0,
          height: '4px',
          background: 'linear-gradient(90deg, #f97316, transparent)',
        }} />

        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.4rem',
          padding: '0.4rem 0.9rem',
          background: 'rgba(249, 115, 22, 0.15)',
          color: '#f97316',
          borderRadius: '999px',
          fontSize: '0.85rem',
          fontWeight: 600,
          marginBottom: '1.25rem',
        }}>
          {isArea ? ' Climbing Area' : ' Crag'}
        </span>

        <h1 style={{
          fontSize: '2.75rem',
          fontWeight: 800,
          letterSpacing: '-0.03em',
          lineHeight: 1.15,
          marginBottom: '0.75rem',
          background: 'linear-gradient(135deg, #e8eaed 0%, #f97316 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
        }}>
          {event.title}
        </h1>

        {locationLine && (
          <p style={{ color: '#8b92a5', fontSize: '1.05rem', marginBottom: '1.5rem' }}>
             {locationLine}
          </p>
        )}

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: '1rem',
          margin: '2rem 0',
          padding: '1.5rem',
          background: '#0f1117',
          borderRadius: '12px',
        }}>
          <div>
            <div style={{ color: '#6b7280', fontSize: '0.8rem', marginBottom: '0.3rem' }}>Routes</div>
            <div style={{ color: '#f97316', fontSize: '1.75rem', fontWeight: 700 }}>
              {event.routes_count ?? 0}
            </div>
          </div>
          <div>
            <div style={{ color: '#6b7280', fontSize: '0.8rem', marginBottom: '0.3rem' }}>Type</div>
            <div style={{ color: '#e8eaed', fontSize: '1.75rem', fontWeight: 700 }}>
              {isArea ? 'Area' : 'Crag'}
            </div>
          </div>
        </div>

        <p style={{
          fontSize: '1.1rem',
          lineHeight: 1.8,
          color: '#b8bcc8',
          marginBottom: '2rem',
        }}>
          {event.description}
        </p>

        {hasCoords && (
          <div style={{
            width: '100%',
            height: '300px',
            borderRadius: '12px',
            overflow: 'hidden',
            border: '1px solid #2a2f3d',
          }}>
            <iframe
              title={`Map of ${event.title}`}
              width="100%"
              height="100%"
              frameBorder="0"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${event.lng - 0.05}%2C${event.lat - 0.05}%2C${event.lng + 0.05}%2C${event.lat + 0.05}&layer=mapnik&marker=${event.lat}%2C${event.lng}`}
              style={{ border: 0 }}
            />
          </div>
        )}

        {hasCoords && (
          <p style={{ marginTop: '1rem', color: '#6b7280', fontSize: '0.85rem' }}>
            Coordinates: {event.lat}, {event.lng}
          </p>
        )}
      </article>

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
          }),
        }}
      />
    </main>
  );
}