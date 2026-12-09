import { notFound } from 'next/navigation';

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

  return (
    <main style={{ maxWidth: '820px', margin: '0 auto', padding: '3rem 2rem' }}>
      <a href="http://localhost:5173" style={{
        color: '#f97316', textDecoration: 'none',
        fontSize: '0.95rem', fontWeight: 500,
      }}>
        ← Back to catalog
      </a>

      <article style={{ marginTop: '2rem' }}>
        <span style={{
          display: 'inline-block',
          padding: '0.4rem 0.9rem',
          background: 'rgba(249, 115, 22, 0.15)',
          color: '#f97316',
          borderRadius: '999px',
          fontSize: '0.85rem',
          fontWeight: 600,
          marginBottom: '1.25rem',
        }}>
          {isArea ? '📍 Climbing Area' : '🧗 Crag'}
        </span>

        <h1 style={{
          fontSize: '2.5rem',
          fontWeight: 800,
          letterSpacing: '-0.03em',
          marginBottom: '1.5rem',
          lineHeight: 1.2,
        }}>
          {event.title}
        </h1>

        <p style={{ fontSize: '1.1rem', lineHeight: 1.8, color: '#b8bcc8' }}>
          {event.description}
        </p>
      </article>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'TouristAttraction',
            name: event.title,
            description: event.description,
          }).replace(/</g, '\\u003c'),
        }}
      />
    </main>
  );
}
