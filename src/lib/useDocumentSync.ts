'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import * as Y from 'yjs';
import { IndexeddbPersistence } from 'y-indexeddb';

// WebSocket sync states exposed to the UI
export type SyncState = 'offline' | 'connecting' | 'syncing' | 'synced' | 'error';

interface UseDocumentSyncOptions {
  docId: string;
  userId?: string;
  userRole?: string;
  wsUrl?: string;
}

interface UseDocumentSyncReturn {
  ydoc: Y.Doc | null;
  syncState: SyncState;
  pendingChanges: number;
}

/**
 * useDocumentSync — the core client-side CRDT sync hook.
 *
 * LIFECYCLE:
 *  1. On mount, creates a Y.Doc and attaches IndexeddbPersistence.
 *     The document is immediately usable offline from local data — zero network calls.
 *  2. When navigator.onLine is true, opens a WebSocket to the Yjs WS server.
 *  3. On connect, performs the Yjs sync protocol (Step 1: send state vector → receive diff).
 *  4. Sends any pending local updates to the server.
 *  5. Listens for broadcasts from other collaborators.
 *  6. On disconnect (network loss), the Y.Doc keeps accumulating local updates.
 *     On reconnect, the state vector diff covers all offline changes.
 *
 * WHY CRDT CONVERGENCE IS GUARANTEED:
 *  Yjs assigns each inserted character a unique (clientId, clock) pair.
 *  When two clients diverge and both insert text offline, each insertion has
 *  a different clientId. On merge, both insertions coexist deterministically:
 *  the CRDT ordering rules (based on clientId priority) decide the final
 *  character order without any manual conflict resolution. The final state is
 *  the same on all peers regardless of which client reconnects first.
 */
export function useDocumentSync({
  docId,
  userId,
  userRole = 'EDITOR',
  wsUrl = process.env.NEXT_PUBLIC_WS_URL ?? 'ws://localhost:1234',
}: UseDocumentSyncOptions): UseDocumentSyncReturn {
  const [ydoc] = useState<Y.Doc>(() => new Y.Doc());
  const [syncState, setSyncState] = useState<SyncState>('offline');
  const [pendingChanges, setPendingChanges] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const idbRef = useRef<IndexeddbPersistence | null>(null);
  const pendingUpdatesRef = useRef<Uint8Array[]>([]);
  const mountedRef = useRef(true);

  // ── IndexedDB persistence (local-first source of truth) ────────────────────
  useEffect(() => {
    // y-indexeddb persists the Y.Doc to IndexedDB automatically.
    // This replaces our manual JSON blob approach from Phase 1.
    // The document loads from local storage on mount — zero network call.
    const idb = new IndexeddbPersistence(`doc-${docId}`, ydoc);
    idbRef.current = idb;

    idb.on('synced', () => {
      console.log(`[Sync] IndexedDB loaded for doc ${docId}`);
    });

    return () => {
      idb.destroy();
    };
  }, [docId, ydoc]);

  // ── Track local changes for the "N pending changes" indicator ──────────────
  useEffect(() => {
    const handleUpdate = (_update: Uint8Array, origin: unknown) => {
      // Only count updates originating locally (not from remote sync)
      if (origin !== 'remote') {
        setPendingChanges((n) => n + 1);
        pendingUpdatesRef.current.push(_update);
      }
    };

    ydoc.on('update', handleUpdate);
    return () => ydoc.off('update', handleUpdate);
  }, [ydoc]);

  // ── WebSocket connection + sync protocol ────────────────────────────────────
  const connect = useCallback(() => {
    if (!userId || !navigator.onLine) return;
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    setSyncState('connecting');

    const url = `${wsUrl}?docId=${encodeURIComponent(docId)}&userId=${encodeURIComponent(userId)}&role=${userRole}`;
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.binaryType = 'arraybuffer';

    ws.onopen = () => {
      if (!mountedRef.current) return;
      setSyncState('syncing');

      // SYNC STEP 1: Send our local state vector to the server.
      // The server will respond with everything we're missing (the diff).
      const stateVector = Y.encodeStateVector(ydoc);
      ws.send(JSON.stringify({
        type: 'sync-step-1',
        stateVector: Array.from(stateVector),
      }));
    };

    ws.onmessage = (event) => {
      if (!mountedRef.current) return;
      try {
        const message = JSON.parse(event.data as string);

        if (message.type === 'sync-step-2') {
          // Server sent us its diff — apply it locally
          const update = new Uint8Array(message.update);
          Y.applyUpdate(ydoc, update, 'remote');

          // Now send all our own pending local updates to the server
          for (const pendingUpdate of pendingUpdatesRef.current) {
            ws.send(JSON.stringify({
              type: 'update',
              update: Array.from(pendingUpdate),
            }));
          }
          pendingUpdatesRef.current = [];
          setPendingChanges(0);
          setSyncState('synced');

        } else if (message.type === 'update') {
          // Another client sent an update — apply it
          const update = new Uint8Array(message.update);
          Y.applyUpdate(ydoc, update, 'remote');
        }
      } catch (err) {
        console.error('[Sync] Error processing WS message:', err);
      }
    };

    ws.onclose = () => {
      if (!mountedRef.current) return;
      setSyncState(navigator.onLine ? 'error' : 'offline');
      wsRef.current = null;

      // Attempt reconnect after 3s if still online
      if (navigator.onLine) {
        setTimeout(connect, 3000);
      }
    };

    ws.onerror = () => {
      // WS server may simply not be running (dev without ws script).
      // Treat as offline rather than error — document still works locally.
      console.info('[Sync] WebSocket unavailable — running in offline/local-only mode.');
      setSyncState('offline');
    };
  }, [docId, userId, userRole, wsUrl, ydoc]);

  // ── Connect/disconnect on online status changes ─────────────────────────────
  useEffect(() => {
    const handleOnline = () => connect();
    const handleOffline = () => {
      setSyncState('offline');
      wsRef.current?.close();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Attempt initial connection
    if (navigator.onLine) connect();

    return () => {
      mountedRef.current = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      wsRef.current?.close();
    };
  }, [connect]);

  return { ydoc, syncState, pendingChanges };
}
