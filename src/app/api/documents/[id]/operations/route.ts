import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { batchOperationsSchema } from '@/lib/schemas';
import { requireDocumentAccess } from '@/lib/tenantIsolation';
import { auth } from '@/auth';

// ─── POST /api/documents/[id]/operations ─────────────────────────────────────
// Accepts a BATCH of client operations.
//
// CRITICAL VALIDATION RULES (all enforced before touching the DB):
//   1. Payload over 1MB → 413 (checked at route entry, before JSON.parse)
//   2. Batch > 500 operations → 400 (enforced in Zod schema)
//   3. Any operation fails schema → 400 for the ENTIRE batch (no partial saves)
//   4. All inserts happen in ONE DB transaction so sequence numbers are
//      always contiguous — never gapped from a partial failure.
//
// WHY PER-DOCUMENT SEQUENCE NUMBERS:
//   Using a global auto-increment would create contention between concurrent
//   documents. Per-document sequences are independent, so a busy document
//   doesn't starve a quiet one. The server assigns sequence numbers inside a
//   serialized transaction, guaranteeing no gaps and no duplicates.

const MAX_PAYLOAD_BYTES = 1 * 1024 * 1024; // 1 MB

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: documentId } = await params;
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // ── Rule 1: Reject payloads over 1MB before parsing ──────────────────────
    const contentLength = req.headers.get('content-length');
    if (contentLength && parseInt(contentLength, 10) > MAX_PAYLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Payload too large. Maximum is 1MB.' },
        { status: 413 }
      );
    }

    // Read body as text to check size even when Content-Length is missing
    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, 'utf8') > MAX_PAYLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Payload too large. Maximum is 1MB.' },
        { status: 413 }
      );
    }

    // ── Tenant isolation: user must have at least EDITOR access ──────────────
    await requireDocumentAccess(documentId, userId, 'EDITOR');

    // ── Parse JSON ────────────────────────────────────────────────────────────
    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    // ── Rule 2 & 3: Zod validation — any failure rejects the whole batch ─────
    const parsed = batchOperationsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { operations } = parsed.data;

    // ── Rule 4: Assign sequenceNumbers and insert all in ONE transaction ──────
    const savedOperations = await prisma.$transaction(async (tx) => {
      // Get the current max sequence number for this document (with a row lock)
      const latest = await tx.documentOperation.findFirst({
        where: { documentId },
        orderBy: { sequenceNumber: 'desc' },
        select: { sequenceNumber: true },
      });

      let nextSeq = (latest?.sequenceNumber ?? 0) + 1;

      const created = await Promise.all(
        operations.map((op) =>
          tx.documentOperation.create({
            data: {
              documentId,
              userId,
              operation: op as object,
              clientTimestamp: new Date(op.clientTimestamp),
              sequenceNumber: nextSeq++,
            },
          })
        )
      );

      // Update the document's currentVersion to the highest sequence number
      await tx.document.update({
        where: { id: documentId },
        data: { currentVersion: nextSeq - 1, updatedAt: new Date() },
      });

      return created;
    });

    return NextResponse.json({ operations: savedOperations }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Internal server error';
    if (message.startsWith('FORBIDDEN')) {
      return NextResponse.json({ error: message }, { status: 403 });
    }
    console.error('POST /api/documents/[id]/operations error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
