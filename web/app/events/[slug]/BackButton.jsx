'use client';

import { useRouter } from 'next/navigation';

export default function BackButton() {
  const router = useRouter();

  function handleBack() {
    // If there's history, go back (works like browser back arrow)
    if (window.history.length > 1) {
      router.back();
    } else {
      // Fallback: go to React app
      window.location.href = 'http://localhost:5173';
    }
  }

  return (
    <button
      onClick={handleBack}
      style={{
        background: 'none',
        border: 'none',
        color: '#f97316',
        fontSize: '0.95rem',
        fontWeight: 500,
        cursor: 'pointer',
        padding: 0,
        fontFamily: 'inherit',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.4rem',
      }}
    >
      ← Back to catalog
    </button>
  );
}