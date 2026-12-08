'use client';

import { useRouter } from 'next/navigation';

export default function BackButton({ className }) {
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
      className={className}
    >
      ← Back to catalog
    </button>
  );
}