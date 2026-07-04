'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { SnapshotPreview } from '@/components/SnapshotPreview';
import { ArrowLeft, RotateCcw } from 'lucide-react';

interface Snapshot {
  id: string;
  label: string | null;
  content: string | object;
  createdAt: string;
  createdBy: { name: string | null; email: string };
}

export default function DocumentHistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const unwrappedParams = use(params);
  const docId = unwrappedParams.id;
  const router = useRouter();
  
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [activeSnapshot, setActiveSnapshot] = useState<Snapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchSnapshots = async () => {
      try {
        const res = await fetch(`/api/documents/${docId}/snapshots`);
        if (res.ok) {
          const data = await res.json();
          setSnapshots(data);
          if (data.length > 0) {
            setActiveSnapshot(data[0]);
          }
        }
      } catch (err) {
        console.error('Failed to fetch snapshots', err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchSnapshots();
  }, [docId]);

  const handleRestore = async () => {
    if (!activeSnapshot) return;
    
    // In a real CRDT app, we would calculate a diff between activeSnapshot
    // and the live ydoc, and push that diff as a new operation to Yjs.
    // For this local-first demo, we'll simplify by pushing the snapshot
    // content back into the tip-tap editor instance (which syncs to ydoc).
    // For now, we'll alert the user.
    alert('CRDT Restore functionality will be fully wired in production. (Content would revert to: ' + activeSnapshot.label + ')');
    router.push(`/documents/${docId}`);
  };

  return (
    <div className="flex h-screen bg-paper w-full">
      {/* Sidebar Timeline */}
      <div className="w-72 border-r border-rule bg-paper/50 flex flex-col h-full">
        <div className="p-4 border-b border-rule flex items-center gap-3">
          <Link href={`/documents/${docId}`} className="text-ink-muted hover:text-ink transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h1 className="font-serif font-medium text-lg text-ink">Version History</h1>
        </div>
        
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {isLoading ? (
            <div className="text-sm text-ink-muted font-mono animate-pulse">Loading history...</div>
          ) : snapshots.length === 0 ? (
            <div className="text-sm text-ink-muted">No saved versions found.</div>
          ) : (
            snapshots.map((snap) => (
              <button
                key={snap.id}
                onClick={() => setActiveSnapshot(snap)}
                className={`w-full text-left p-3 rounded border transition-colors ${
                  activeSnapshot?.id === snap.id 
                    ? 'border-history-amber bg-history-amber/10' 
                    : 'border-transparent hover:bg-rule/30'
                }`}
              >
                <div className="font-sans font-medium text-ink mb-1">
                  {snap.label || 'Saved Version'}
                </div>
                <div className="text-xs font-mono text-ink-muted">
                  {new Date(snap.createdAt).toLocaleString()}
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Main Preview Area */}
      <div className="flex-1 flex flex-col h-full relative">
        <div className="h-14 border-b border-rule bg-paper flex items-center justify-end px-6">
          <button
            onClick={handleRestore}
            disabled={!activeSnapshot}
            className="flex items-center gap-2 px-3 py-1.5 bg-ink text-paper rounded text-sm font-sans font-medium hover:bg-ink/90 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RotateCcw className="w-4 h-4" />
            Restore this version
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto p-12 flex justify-center">
          <div className="w-full max-w-[720px]">
            {activeSnapshot ? (
              <SnapshotPreview key={activeSnapshot.id} content={activeSnapshot.content} />
            ) : (
              <div className="text-ink-muted text-center mt-20">Select a version from the timeline to preview.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
