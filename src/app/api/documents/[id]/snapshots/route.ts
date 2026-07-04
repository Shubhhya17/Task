import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireDocumentAccess } from '@/lib/tenantIsolation';
import { createSnapshotSchema } from '@/lib/schemas';
import { auth } from '@/auth';
import { Prisma } from '@prisma/client';

// ─── GET /api/documents/[id]/snapshots ───────────────────────────────────────
// Fetch all manual snapshots for a document to render in the MarginRail.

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

    await requireDocumentAccess(documentId, userId, 'VIEWER');

    const snapshots = await prisma.documentSnapshot.findMany({
      where: { documentId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        label: true,
        createdAt: true,
        createdBy: { select: { name: true, email: true } },
      },
    });

    return NextResponse.json(snapshots);
  } catch (error) {
    console.error('GET /api/documents/[id]/snapshots error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// ─── POST /api/documents/[id]/snapshots ──────────────────────────────────────
// Save a new named version (snapshot) of the document.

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

    await requireDocumentAccess(documentId, userId, 'EDITOR');

    const body = await req.json();
    const parsed = createSnapshotSchema.safeParse(body);
    
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const { content, label } = parsed.data;

    const snapshot = await prisma.documentSnapshot.create({
      data: {
        documentId,
        createdById: userId,
        content: content as Prisma.InputJsonValue,
        label: label || 'Saved Version',
      },
    });

    return NextResponse.json(snapshot, { status: 201 });
  } catch (error) {
    console.error('POST /api/documents/[id]/snapshots error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
