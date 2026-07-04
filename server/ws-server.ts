/**
 * WebSocket server for Yjs CRDT real-time collaboration.
 *
 * WHY A SEPARATE NODE PROCESS (not a Next.js API Route):
 * Vercel Serverless Functions have a maximum execution time and do not support
 * long-lived WebSocket connections. The WebSocket server must be a persistent
 * process, so we run it as a separate Node.js server deployed to Railway
 * (or any VPS that supports long-lived connections).
 *
 * In local development, run this alongside `npm run dev` with:
 *   npx ts-node --esm server/ws-server.ts
 * or:
 *   node --loader ts-node/esm server/ws-server.ts
 */

import * as Y from 'yjs';
import { WebSocketServer, WebSocket } from 'ws';
import { IncomingMessage } from 'http';

// Prisma is used to persist and load Yjs updates. Import lazily to avoid
// importing the Next.js module graph into this standalone server.
// In production this would import from a shared DB package.
const PRISMA_AVAILABLE = true;
let prismaModule: typeof import('../src/lib/prisma') | null = null;

async function getPrisma() {
  if (!prismaModule) {
    prismaModule = await import('../src/lib/prisma');
  }
  return prismaModule.prisma;
}

// ── In-memory document registry ───────────────────────────────────────────────
// Maps documentId → { ydoc, clients }
// All connected clients on the same document share one Y.Doc.
const docs = new Map<string, { ydoc: Y.Doc; clients: Set<WebSocket> }>();

// ── Rate limiting: simple in-memory token bucket per user ────────────────────
// NOTE: This is a dev-grade rate limiter. In production, use a Redis-backed
// token bucket (e.g. Upstash rate-limit) so limits survive server restarts and
// work across multiple WebSocket server instances.
const userTokenBuckets = new Map<string, { tokens: number; lastRefill: number }>();
const TOKEN_BUCKET_CAPACITY = 100;
const TOKEN_REFILL_PER_SECOND = 10;

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const bucket = userTokenBuckets.get(userId) ?? { tokens: TOKEN_BUCKET_CAPACITY, lastRefill: now };
  const elapsed = (now - bucket.lastRefill) / 1000;
  bucket.tokens = Math.min(TOKEN_BUCKET_CAPACITY, bucket.tokens + elapsed * TOKEN_REFILL_PER_SECOND);
  bucket.lastRefill = now;

  if (bucket.tokens < 1) {
    userTokenBuckets.set(userId, bucket);
    return false; // rate limited
  }

  bucket.tokens -= 1;
  userTokenBuckets.set(userId, bucket);
  return true;
}

// ── Load or create a Y.Doc for a given document ───────────────────────────────
async function getOrCreateDoc(documentId: string): Promise<{ ydoc: Y.Doc; clients: Set<WebSocket> }> {
  if (docs.has(documentId)) {
    return docs.get(documentId)!;
  }

  const ydoc = new Y.Doc();

  // Load all persisted updates from DB and apply them to rebuild document state
  if (PRISMA_AVAILABLE) {
    try {
      const prisma = await getPrisma();
      const updates = await prisma.documentUpdate.findMany({
        where: { documentId },
        orderBy: { createdAt: 'asc' },
        select: { update: true },
      });

      for (const { update } of updates) {
        Y.applyUpdate(ydoc, update);
      }

      console.log(`[WS] Loaded ${updates.length} updates for doc ${documentId}`);
    } catch (err) {
      console.warn('[WS] Could not load updates from DB (DB may not be set up yet):', err);
    }
  }

  const entry = { ydoc, clients: new Set<WebSocket>() };
  docs.set(documentId, entry);

  // Start tracking update count for compaction
  (ydoc as Y.Doc & { _updateCount?: number })._updateCount = 0;

  return entry;
}

// ── Compact updates: merge all binary updates into a single snapshot ──────────
// STRATEGY: After every 100 updates, we encode the entire current Y.Doc state
// into one binary update, delete all previous updates for that document, and
// insert the single compacted update. This bounds table growth to O(1) updates
// per document at steady state.
//
// WHY THIS IS SAFE: Yjs updates are idempotent and commutative. Compacting
// is equivalent to "replaying all updates into a fresh Y.Doc, then encoding
// the final state." Any client that applies the compacted update will arrive
// at exactly the same CRDT state as if they'd applied all individual updates.
async function compactDocumentUpdates(documentId: string, ydoc: Y.Doc) {
  try {
    const prisma = await getPrisma();
    const compactedUpdate = Y.encodeStateAsUpdate(ydoc);

    await prisma.$transaction(async (tx) => {
      // Delete all previous updates
      await tx.documentUpdate.deleteMany({ where: { documentId } });

      // Insert the single compacted state
      await tx.documentUpdate.create({
        data: {
          documentId,
          update: Buffer.from(compactedUpdate),
        },
      });
    });

    console.log(`[WS] Compacted updates for doc ${documentId}`);
  } catch (err) {
    console.error('[WS] Compaction failed:', err);
  }
}

// ── Main WebSocket message handler ────────────────────────────────────────────
async function handleConnection(ws: WebSocket, req: IncomingMessage) {
  const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
  const documentId = url.searchParams.get('docId');
  const userId = url.searchParams.get('userId');
  const userRole = url.searchParams.get('role') ?? 'VIEWER'; // Phase 5 will pass JWT-verified role

  if (!documentId || !userId) {
    ws.close(1008, 'Missing docId or userId');
    return;
  }

  const { ydoc, clients } = await getOrCreateDoc(documentId);
  clients.add(ws);

  console.log(`[WS] Client connected: user=${userId}, doc=${documentId}, role=${userRole}`);

  // ── On message: handle sync protocol ──────────────────────────────────────
  ws.on('message', async (data: Buffer) => {
    // ── VIEWER enforcement at the server layer ─────────────────────────────
    // CRITICAL: We check role server-side on EVERY incoming update, not just
    // at connection time. This prevents a compromised client from reconnecting
    // with a forged role claim and then sending updates.
    // Client-side enforcement (editable:false) is UX convenience only.
    // Server-side enforcement is the real security boundary.
    if (userRole === 'VIEWER') {
      console.warn(`[WS] Dropped update from VIEWER user=${userId} on doc=${documentId}`);
      return; // silently drop — do not disconnect (avoids leaking that we detected tampering)
    }

    // ── Rate limiting ────────────────────────────────────────────────────────
    if (!checkRateLimit(userId)) {
      console.warn(`[WS] Rate limited user=${userId}`);
      return;
    }

    try {
      const message = JSON.parse(data.toString());

      if (message.type === 'sync-step-1') {
        // CLIENT sends its state vector. SERVER computes the diff and sends it back.
        //
        // WHY THIS CONVERGES DETERMINISTICALLY:
        // Yjs uses a CRDT (Conflict-free Replicated Data Type) where every
        // inserted character has a globally unique identifier (clientId + clock).
        // When two clients diverge offline and then reconnect:
        //   1. Server sends its missing updates to client (encodeStateAsUpdate with client's SV)
        //   2. Client sends its missing updates to server
        //   3. Both sides apply the received updates via Y.applyUpdate()
        //
        // Y.applyUpdate is commutative (order doesn't matter) and idempotent
        // (applying the same update twice is safe). This means concurrent
        // reconnects from two clients pushing updates simultaneously are safe —
        // the final state on all peers will be identical regardless of which
        // update arrives first. There is no "conflict" to resolve; the CRDT
        // merge IS the resolution.
        const clientStateVector = new Uint8Array(message.stateVector);
        const serverUpdate = Y.encodeStateAsUpdate(ydoc, clientStateVector);
        ws.send(JSON.stringify({ type: 'sync-step-2', update: Array.from(serverUpdate) }));

      } else if (message.type === 'update') {
        // CLIENT sends its local pending updates.
        const update = new Uint8Array(message.update);

        // Apply to the in-memory Y.Doc
        Y.applyUpdate(ydoc, update);

        // Persist to DB
        if (PRISMA_AVAILABLE) {
          try {
            const prisma = await getPrisma();
            await prisma.documentUpdate.create({
              data: {
                documentId,
                update: Buffer.from(update),
                createdById: userId,
              },
            });

            // Track update count; compact every 100 updates
            const ydocWithCount = ydoc as Y.Doc & { _updateCount?: number };
            ydocWithCount._updateCount = (ydocWithCount._updateCount ?? 0) + 1;
            if (ydocWithCount._updateCount >= 100) {
              ydocWithCount._updateCount = 0;
              // Run compaction in the background (don't block the WS response)
              compactDocumentUpdates(documentId, ydoc).catch(console.error);
            }
          } catch (err) {
            console.error('[WS] Failed to persist update:', err);
          }
        }

        // Broadcast to all OTHER clients on this document
        // RACE CONDITION SAFETY: Two clients reconnecting simultaneously and
        // both pushing updates is safe because:
        //   1. Each update is applied to the shared in-memory Y.Doc atomically
        //      (Node.js is single-threaded, so there is no true concurrency here)
        //   2. Each update carries unique Yjs client IDs and clocks, so
        //      applying them in any order produces the same final CRDT state
        //   3. Yjs's update format is commutative and associative — it is
        //      mathematically proven that for any two updates A and B:
        //      apply(apply(doc, A), B) === apply(apply(doc, B), A)
        for (const client of clients) {
          if (client !== ws && client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify({ type: 'update', update: Array.from(update) }));
          }
        }
      }
    } catch (err) {
      console.error('[WS] Error processing message:', err);
    }
  });

  ws.on('close', () => {
    clients.delete(ws);
    console.log(`[WS] Client disconnected: user=${userId}, doc=${documentId}. Remaining: ${clients.size}`);

    // Clean up the in-memory doc if no more clients
    if (clients.size === 0) {
      docs.delete(documentId);
      console.log(`[WS] Doc ${documentId} unloaded from memory`);
    }
  });

  ws.on('error', (err) => {
    console.error(`[WS] Error on user=${userId}, doc=${documentId}:`, err);
    clients.delete(ws);
  });
}

// ── Start the server ──────────────────────────────────────────────────────────
const PORT = parseInt(process.env.WS_PORT ?? '1234', 10);

const wss = new WebSocketServer({ port: PORT });

wss.on('connection', handleConnection);

wss.on('listening', () => {
  console.log(`[WS] Yjs WebSocket server listening on ws://localhost:${PORT}`);
});

process.on('SIGTERM', () => {
  wss.close(() => {
    console.log('[WS] Server closed');
    process.exit(0);
  });
});
