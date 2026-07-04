// Reusable tenant-isolation query helper.
// EVERY query for documents/operations/snapshots must go through this helper.
//
// WHY: Without scoping every query to the current user's accessible documents,
// a user could enumerate document IDs and read or write documents they have
// no role in. This is horizontal privilege escalation — the most common
// multi-tenant data breach. Centralizing this in ONE helper (rather than
// repeating WHERE clauses in every route) means a single code review point
// and guarantees we never accidentally forget the filter.

import { prisma } from '@/lib/prisma';

/**
 * Returns all documentIds that the given user can access (as owner or collaborator).
 * Use this in every Prisma query that touches documents.
 */
export async function getAccessibleDocumentIds(userId: string): Promise<string[]> {
  const collaborations = await prisma.documentCollaborator.findMany({
    where: { userId },
    select: { documentId: true },
  });
  return collaborations.map((c) => c.documentId);
}

/**
 * Verify that a user has at minimum the given role on a document.
 * Returns the collaborator record if access is allowed, throws otherwise.
 */
export async function requireDocumentAccess(
  documentId: string,
  userId: string,
  minimumRole: 'VIEWER' | 'EDITOR' | 'OWNER' = 'VIEWER'
) {
  const roleHierarchy = { VIEWER: 0, EDITOR: 1, OWNER: 2 };

  const collab = await prisma.documentCollaborator.findUnique({
    where: { documentId_userId: { documentId, userId } },
  });

  if (!collab) {
    throw new Error('FORBIDDEN: User does not have access to this document');
  }

  if (roleHierarchy[collab.role] < roleHierarchy[minimumRole]) {
    throw new Error(`FORBIDDEN: Requires ${minimumRole} role, user has ${collab.role}`);
  }

  return collab;
}
