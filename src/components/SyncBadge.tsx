'use client';

import type { SyncState } from '@/lib/useDocumentSync';

interface SyncBadgeProps {
  state?: SyncState;
  pendingCount?: number;
}

export function SyncBadge({ state = 'synced', pendingCount = 0 }: SyncBadgeProps) {
  return (
    <div className="relative h-6 w-32 flex items-center justify-end font-mono text-xs">
      
      {/* Offline State */}
      <div 
        className={`absolute right-0 flex items-center gap-1.5 transition-opacity duration-400 motion-reduce:transition-none ${
          state === 'offline' || state === 'error' ? 'opacity-100 text-danger' : 'opacity-0 pointer-events-none text-danger'
        }`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-danger"></span>
        Offline
      </div>
      
      {/* Connecting State */}
      <div 
        className={`absolute right-0 flex items-center gap-1.5 transition-opacity duration-400 motion-reduce:transition-none ${
          state === 'connecting' ? 'opacity-100 text-sync-blue' : 'opacity-0 pointer-events-none text-sync-blue'
        }`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-sync-blue animate-pulse"></span>
        Connecting...
      </div>

      {/* Syncing State */}
      <div 
        className={`absolute right-0 flex items-center gap-1.5 transition-opacity duration-400 motion-reduce:transition-none ${
          state === 'syncing' ? 'opacity-100 text-sync-blue' : 'opacity-0 pointer-events-none text-sync-blue'
        }`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-sync-blue animate-pulse"></span>
        Syncing
      </div>
      
      {/* Synced State */}
      <div 
        className={`absolute right-0 flex items-center gap-1.5 transition-opacity duration-400 motion-reduce:transition-none ${
          state === 'synced' ? 'opacity-100 text-ink-muted' : 'opacity-0 pointer-events-none text-ink-muted'
        }`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-ink-muted"></span>
        {pendingCount > 0 ? `${pendingCount} unsaved` : 'Synced'}
      </div>
      
    </div>
  );
}
