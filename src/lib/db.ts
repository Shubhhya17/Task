import { openDB, DBSchema, IDBPDatabase } from 'idb';

export type SyncStatus = 'synced' | 'pending' | 'conflict';

export interface DocumentRecord {
  id: string;
  title: string;
  content: string; // JSON string of TipTap content
  ownerId: string;
  createdAt: number;
  updatedAt: number;
  syncStatus: SyncStatus;
}

export interface PendingOp {
  id: string;
  docId: string;
  operation: string; // JSON string
  timestamp: number;
  synced: boolean;
}

interface EditorDB extends DBSchema {
  documents: {
    key: string;
    value: DocumentRecord;
    indexes: { 'by-updatedAt': number };
  };
  pendingOps: {
    key: string;
    value: PendingOp;
    indexes: { 'by-docId': string };
  };
}

let dbPromise: Promise<IDBPDatabase<EditorDB>> | null = null;

export function getDB() {
  if (typeof window === 'undefined') return null;
  
  if (!dbPromise) {
    dbPromise = openDB<EditorDB>('editor-db', 1, {
      upgrade(db) {
        const docStore = db.createObjectStore('documents', { keyPath: 'id' });
        docStore.createIndex('by-updatedAt', 'updatedAt');

        const opStore = db.createObjectStore('pendingOps', { keyPath: 'id' });
        opStore.createIndex('by-docId', 'docId');
      },
    });
  }
  return dbPromise;
}

// Helper methods
export async function getAllDocuments(): Promise<DocumentRecord[]> {
  const db = await getDB();
  if (!db) return [];
  return db.getAllFromIndex('documents', 'by-updatedAt');
}

export async function getDocument(id: string): Promise<DocumentRecord | undefined> {
  const db = await getDB();
  if (!db) return undefined;
  return db.get('documents', id);
}

export async function saveDocument(doc: DocumentRecord): Promise<void> {
  const db = await getDB();
  if (!db) return;
  await db.put('documents', doc);
}

export async function deleteDocument(id: string): Promise<void> {
  const db = await getDB();
  if (!db) return;
  await db.delete('documents', id);
}

export async function addPendingOp(op: PendingOp): Promise<void> {
  const db = await getDB();
  if (!db) return;
  await db.put('pendingOps', op);
}
