import { create } from 'zustand';
import { DocumentRecord, getAllDocuments, saveDocument, deleteDocument, getDocument } from '@/lib/db';
import { v4 as uuidv4 } from 'uuid';

interface EditorState {
  documents: DocumentRecord[];
  activeDocument: DocumentRecord | null;
  isLoading: boolean;
  
  // Actions
  loadDocuments: () => Promise<void>;
  loadActiveDocument: (id: string) => Promise<void>;
  createDocument: (title?: string) => Promise<string>;
  updateActiveDocument: (content: string, title?: string) => Promise<void>;
  removeDocument: (id: string) => Promise<void>;
  setActiveDocument: (doc: DocumentRecord | null) => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  documents: [],
  activeDocument: null,
  isLoading: true,

  loadDocuments: async () => {
    set({ isLoading: true });
    const docs = await getAllDocuments();
    set({ documents: docs, isLoading: false });
  },

  loadActiveDocument: async (id: string) => {
    set({ isLoading: true });
    const doc = await getDocument(id);
    if (doc) {
      set({ activeDocument: doc, isLoading: false });
    } else {
      set({ activeDocument: null, isLoading: false });
    }
  },

  createDocument: async (title: string = 'Untitled Document') => {
    const newDoc: DocumentRecord = {
      id: crypto.randomUUID(), // or uuidv4 if installed
      title,
      content: '', // Empty tip tap content
      ownerId: 'local-user',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      syncStatus: 'pending',
    };
    await saveDocument(newDoc);
    set((state) => ({ documents: [newDoc, ...state.documents] }));
    return newDoc.id;
  },

  updateActiveDocument: async (content: string, title?: string) => {
    const { activeDocument } = get();
    if (!activeDocument) return;

    const updatedDoc = {
      ...activeDocument,
      content,
      title: title ?? activeDocument.title,
      updatedAt: Date.now(),
      syncStatus: 'pending' as const, // Will be synced later
    };

    // Optimistic UI update
    set({ activeDocument: updatedDoc });
    
    // Persist to IDB
    await saveDocument(updatedDoc);
    
    // Also update in list if present
    set((state) => ({
      documents: state.documents.map((d) => (d.id === updatedDoc.id ? updatedDoc : d)),
    }));
  },

  removeDocument: async (id: string) => {
    await deleteDocument(id);
    set((state) => ({
      documents: state.documents.filter((d) => d.id !== id),
    }));
  },

  setActiveDocument: (doc) => set({ activeDocument: doc }),
}));
