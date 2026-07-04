import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireDocumentAccess } from '@/lib/tenantIsolation';
import { auth } from '@/auth';

// ─── GET /api/documents/[id] ──────────────────────────────────────────────────
// Returns a document along with all operations since a given sequenceNumber.
// Query param: ?since=<sequenceNumber>  (defaults to 0 = all operations)

export async function GET(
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

    // Tenant isolation: verify the user has at least VIEWER access
    await requireDocumentAccess(documentId, userId, 'VIEWER');

    const sinceParam = req.nextUrl.searchParams.get('since');
    const since = sinceParam ? parseInt(sinceParam, 10) : 0;

    const [document, operations] = await Promise.all([
      prisma.document.findUnique({
        where: { id: documentId },
        select: { id: true, title: true, ownerId: true, currentVersion: true, createdAt: true, updatedAt: true },
      }),
      prisma.documentOperation.findMany({
        where: { documentId, sequenceNumber: { gt: since } },
        orderBy: { sequenceNumber: 'asc' },
      }),
    ]);

    if (!document) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    return NextResponse.json({ document, operations });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Internal server error';
    if (message.startsWith('FORBIDDEN')) {
      return NextResponse.json({ error: message }, { status: 403 });
    }
    console.error('GET /api/documents/[id] error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
