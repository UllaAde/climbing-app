export default async function sitemap() {
  const baseUrl = 'http://localhost:3000';

  let events = [];
  try {
    const res = await fetch('http://127.0.0.1:8000/api/events', {
      cache: 'no-store',
    });
    if (res.ok) events = await res.json();
  } catch {
    events = [];
  }

  return [
    { url: baseUrl, lastModified: new Date() },
    ...events.map((e) => ({
      url: `${baseUrl}/events/${e.slug}`,
      lastModified: new Date(),
    })),
  ];
}