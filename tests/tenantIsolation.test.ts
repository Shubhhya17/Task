import { expect, test, vi } from 'vitest';
import { requireDocumentAccess } from '../src/lib/tenantIsolation';
import { prisma } from '../src/lib/prisma';

// Mock Prisma
vi.mock('../src/lib/prisma', () => ({
  prisma: {
    documentCollaborator: {
      findUnique: vi.fn(),
    },
  },
}));

test('requireDocumentAccess allows access if user has sufficient role', async () => {
  vi.mocked(prisma.documentCollaborator.findUnique).mockResolvedValueOnce({
    documentId: 'doc1',
    userId: 'user1',
    role: 'EDITOR',
  });

  const result = await requireDocumentAccess('doc1', 'user1', 'VIEWER');
  expect(result.role).toBe('EDITOR');
});

test('requireDocumentAccess throws if user lacks sufficient role', async () => {
  vi.mocked(prisma.documentCollaborator.findUnique).mockResolvedValueOnce({
    documentId: 'doc1',
    userId: 'user1',
    role: 'VIEWER',
  });

  await expect(requireDocumentAccess('doc1', 'user1', 'EDITOR')).rejects.toThrow(/Requires EDITOR/);
});

test('requireDocumentAccess throws if user is not a collaborator', async () => {
  vi.mocked(prisma.documentCollaborator.findUnique).mockResolvedValueOnce(null);

  await expect(requireDocumentAccess('doc1', 'user1', 'VIEWER')).rejects.toThrow(/FORBIDDEN/);
});
