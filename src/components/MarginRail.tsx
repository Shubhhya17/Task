'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';

interface Snapshot {
  id: string;
  label: string | null;
  createdAt: string;
  createdBy: { name: string | null; email: string };
}

export function MarginRail() {
  const [hoveredDot, setHoveredDot] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const params = useParams();
  const docId = params.id as string;

  useEffect(() => {
    const fetchSnapshots = async () => {
      try {
        const res = await fetch(`/api/documents/${docId}/snapshots`);
        if (res.ok) {
          const data = await res.json();
          setSnapshots(data);
        }
      } catch (err) {
        console.error('Failed to fetch snapshots', err);
      }
    };

    fetchSnapshots();

    // Listen for custom event from DocumentEditor
    window.addEventListener('refresh-snapshots', fetchSnapshots);
    return () => window.removeEventListener('refresh-snapshots', fetchSnapshots);
  }, [docId]);

  // Format relative time (e.g., "10m ago", "1h ago")
  const getRelativeTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffDays > 0) return `${diffDays}d ago`;
    if (diffHours > 0) return `${diffHours}h ago`;
    if (diffMins > 0) return `${diffMins}m ago`;
    return 'Just now';
  };

  return (
    <div className="w-[48px] h-full shrink-0 border-l border-rule bg-paper relative flex flex-col items-center py-12 z-20">
      
      {/* The Spine */}
      <div className="absolute top-[64px] bottom-[64px] w-[1px] bg-rule z-0"></div>

      {/* Current Live Document Dot */}
      <div className="relative z-10 mb-12">
        <button
          className="w-3.5 h-3.5 rounded-full bg-history-amber border-2 border-paper transition-transform duration-150 motion-reduce:transition-none hover:scale-115 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sync-blue focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
          onMouseEnter={() => setHoveredDot('live')}
          onMouseLeave={() => setHoveredDot(null)}
          aria-label="Current live version"
        >
          <span className="sr-only">Current live version</span>
        </button>
        
        {/* Tooltip */}
        {hoveredDot === 'live' && (
          <div className="absolute right-full mr-4 top-1/2 -translate-y-1/2 bg-ink text-paper text-xs font-mono px-2 py-1 rounded whitespace-nowrap shadow-sm pointer-events-none">
            Current state
          </div>
        )}
      </div>

      {/* Historical Versions */}
      <div className="flex flex-col items-center gap-12 w-full z-10 relative">
        {snapshots.map((snap) => (
          <div key={snap.id} className="relative">
            <Link
              href={`/documents/${docId}/history`}
              className="block w-2.5 h-2.5 rounded-full bg-history-amber transition-transform duration-150 motion-reduce:transition-none hover:scale-115 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sync-blue focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
              onMouseEnter={() => setHoveredDot(snap.id)}
              onMouseLeave={() => setHoveredDot(null)}
              aria-label={`Version: ${snap.label || 'Saved Version'}, by ${snap.createdBy.name || snap.createdBy.email}, ${getRelativeTime(snap.createdAt)}`}
            >
              <span className="sr-only">
                Version: {snap.label || 'Saved Version'} by {snap.createdBy.name || snap.createdBy.email}, {getRelativeTime(snap.createdAt)}
              </span>
            </Link>
            
            {/* Tooltip */}
            {hoveredDot === snap.id && (
              <div className="absolute right-full mr-4 top-1/2 -translate-y-1/2 flex flex-col items-end bg-ink text-paper text-xs font-mono px-3 py-2 rounded shadow-sm pointer-events-none whitespace-nowrap">
                <span className="font-sans font-medium text-paper mb-1">{snap.label || 'Saved Version'}</span>
                <span className="text-paper/70">
                  {snap.createdBy.name || snap.createdBy.email || 'You'} • {getRelativeTime(snap.createdAt)}
                </span>
              </div>
            )}
          </div>
        ))}
      </div>
      
    </div>
  );
}
