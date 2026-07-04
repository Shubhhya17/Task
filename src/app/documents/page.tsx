'use client';

import { useEditorStore } from '@/store/useStore';
import { useRouter } from 'next/navigation';
import { FileText, Plus } from 'lucide-react';
import { SyncBadge } from '@/components/SyncBadge';

export default function DocumentsDashboard() {
  const { createDocument } = useEditorStore();
  const router = useRouter();

  const handleCreate = async () => {
    const id = await createDocument('Untitled Document');
    router.push(`/documents/${id}`);
  };

  return (
    <div className="flex flex-col h-full w-full">
      {/* Header bar */}
      <div className="h-[56px] shrink-0 border-b border-rule flex items-center justify-between px-6 pl-12">
        <div className="font-serif text-lg font-medium">Home</div>
        <SyncBadge />
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col items-center justify-center p-8">
        <div className="max-w-md w-full text-center">
          <h1 className="font-serif text-4xl mb-4 text-ink">Local-First Editor</h1>
          <p className="text-ink-muted mb-8 leading-relaxed font-sans">
            A fast, offline-capable document editor with real-time sync and time-travel version history.
          </p>
          
          <button
            onClick={handleCreate}
            className="inline-flex items-center gap-2 bg-ink text-paper px-6 py-3 rounded text-sm font-medium hover:bg-ink/90 transition-colors focus-visible:outline-none"
          >
            <Plus className="w-4 h-4" />
            Create new document
          </button>
        </div>
      </div>
    </div>
  );
}
