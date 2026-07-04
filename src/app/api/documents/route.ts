import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createDocumentSchema } from '@/lib/schemas';
import { getAccessibleDocumentIds } from '@/lib/tenantIsolation';

import { auth } from '@/auth';

// ─── POST /api/documents ───────────────────────────────────────────────────────
// Creates a new document and automatically gives the creating user OWNER role.

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = createDocumentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const { title = 'Untitled Document' } = parsed.data;

    // Create document + OWNER collaborator in a single transaction
    const document = await prisma.$transaction(async (tx) => {
      const doc = await tx.document.create({
        data: { title, ownerId: userId },
      });
      await tx.documentCollaborator.create({
        data: { documentId: doc.id, userId, role: 'OWNER' },
      });
      return doc;
    });

    return NextResponse.json(document, { status: 201 });
  } catch (error) {
    console.error('POST /api/documents error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// ─── GET /api/documents ────────────────────────────────────────────────────────
// Lists all documents the user has access to (as owner or collaborator).
// Tenant isolation: only returns docs in DocumentCollaborator for this user.

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const accessibleIds = await getAccessibleDocumentIds(userId);

    const documents = await prisma.document.findMany({
      where: { id: { in: accessibleIds } },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        title: true,
        ownerId: true,
        createdAt: true,
        updatedAt: true,
        currentVersion: true,
        collaborators: {
          where: { userId },
          select: { role: true },
        },
      },
    });

    return NextResponse.json(documents);
  } catch (error) {
    console.error('GET /api/documents error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
