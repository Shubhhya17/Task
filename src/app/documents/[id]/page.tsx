'use client';

import { useEffect, useState, use } from 'react';
import { useEditorStore } from '@/store/useStore';
import { useRouter } from 'next/navigation';
import { SyncBadge } from '@/components/SyncBadge';
import { DocumentEditor } from '@/components/Editor';
import { MarginRail } from '@/components/MarginRail';
import { useDocumentSync } from '@/lib/useDocumentSync';

export default function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const unwrappedParams = use(params);
  const router = useRouter();
  const { activeDocument, loadActiveDocument, isLoading, updateActiveDocument } = useEditorStore();
  const [title, setTitle] = useState('');

  // Phase 3: Yjs CRDT Sync
  const { ydoc, syncState, pendingChanges } = useDocumentSync({
    docId: unwrappedParams.id,
    userId: 'local-user', // Phase 5 will use real user
  });

  useEffect(() => {
    loadActiveDocument(unwrappedParams.id);
  }, [unwrappedParams.id, loadActiveDocument]);

  useEffect(() => {
    if (activeDocument && !title) {
      setTitle(activeDocument.title);
    }
  }, [activeDocument, title]);

  if (isLoading) {
    return <div className="p-8 text-ink-muted font-sans">Loading document...</div>;
  }

  if (!activeDocument && !isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <h2 className="font-serif text-2xl mb-4 text-ink">Document not found</h2>
        <button onClick={() => router.push('/documents')} className="text-sync-blue hover:underline font-sans">
          Go back to dashboard
        </button>
      </div>
    );
  }

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTitle(e.target.value);
    if (activeDocument) {
      updateActiveDocument(activeDocument.content, e.target.value);
    }
  };

  return (
    <div className="flex flex-col h-full w-full">
      {/* Header bar: minimal, 56px, document title in serif face, sync status pill on the right */}
      <div className="h-[56px] shrink-0 border-b border-rule flex items-center justify-between px-6 pl-12 bg-paper z-10">
        <input
          type="text"
          value={title}
          onChange={handleTitleChange}
          className="font-serif text-xl font-medium bg-transparent border-none outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sync-blue focus-visible:ring-offset-2 focus-visible:ring-offset-paper rounded px-1 -ml-1 text-ink w-1/2"
          placeholder="Untitled Document"
        />
        <SyncBadge state={syncState} pendingCount={pendingChanges} />
      </div>
      
      {/* Editor Content Area + Margin Rail */}
      <div className="flex-1 relative flex overflow-hidden">
        
        {/* Scrollable Editor Container */}
        <div className="flex-1 overflow-y-auto px-6 py-12 scroll-smooth flex justify-center">
          <div className="w-full max-w-[720px]">
            {ydoc && (
              <DocumentEditor ydoc={ydoc} />
            )}
          </div>
        </div>

        {/* Margin Rail on the right edge of the editor pane */}
        <MarginRail />
        
      </div>
    </div>
  );
}
