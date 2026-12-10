'use client';
import { useState } from 'react';

/** Fallback crest: a plain shield with an open book. Deliberately generic, not the official emblem. */
function Crest({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Panjab University" className="logo-crest">
      <path d="M24 3 6 9v13c0 11 7.6 19.2 18 23 10.4-3.8 18-12 18-23V9L24 3Z" fill="#7A1C1C" stroke="#D97706" strokeWidth="2" />
      <path d="M12 17c4-1.4 8-1.2 12 1.4 4-2.6 8-2.8 12-1.4v14c-4-1.4-8-1.2-12 1.4-4-2.6-8-2.8-12-1.4V17Z" fill="#F8FAFC" />
      <path d="M24 18.4v14" stroke="#7A1C1C" strokeWidth="1.6" />
    </svg>
  );
}

/**
 * Official logo is expected at /public/pu-logo.png. If the file is missing the crest above is shown,
 * so the header never renders a broken image.
 */
export default function PuLogo({ size = 44 }: { size?: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <Crest size={size} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/pu-logo.png" alt="Panjab University" width={size} height={size} className="logo-img" onError={() => setFailed(true)} />
  );
}
