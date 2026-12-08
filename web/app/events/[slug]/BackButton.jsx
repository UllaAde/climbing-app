'use client';

export default function BackButton({ className }) {
  function handleBack() {
    const catalog = new URL('/#catalog', window.location.origin);
    if (catalog.port === '3000') catalog.port = '5173';
    window.location.assign(catalog);
  }

  return (
    <button
      onClick={handleBack}
      className={className}
    >
      ← Back to catalog
    </button>
  );
}
