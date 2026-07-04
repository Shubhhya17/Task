'use client';

import { useState, useEffect } from 'react';
import { useEditorStore } from '@/store/useStore';
import { useRouter, usePathname } from 'next/navigation';
import { FileText, Plus, PanelLeftClose, PanelLeftOpen } from 'lucide-react';

export default function DocumentsLayout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const { documents, loadDocuments, createDocument } = useEditorStore();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleCreate = async () => {
    const id = await createDocument('Untitled Document');
    router.push(`/documents/${id}`);
  };

  return (
    <div className="flex h-screen w-full bg-paper overflow-hidden text-ink">
      {/* Sidebar */}
      <div 
        className={`flex flex-col border-r border-rule bg-paper transition-all duration-300 ease-in-out ${
          sidebarOpen ? 'w-[240px]' : 'w-0 border-r-0'
        } overflow-hidden shrink-0`}
      >
        <div className="flex items-center justify-between p-4 h-[56px] border-b border-rule shrink-0">
          <span className="font-serif font-medium truncate">Documents</span>
          <button 
            onClick={handleCreate}
            className="p-1 hover:bg-rule/50 rounded transition-colors text-ink-muted hover:text-ink focus-visible:outline-none"
            aria-label="New document"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto py-2">
          {documents.map((doc) => (
            <button
              key={doc.id}
              onClick={() => router.push(`/documents/${doc.id}`)}
              className={`w-full text-left px-4 py-2 text-sm truncate focus-visible:outline-none transition-colors ${
                pathname === `/documents/${doc.id}` 
                  ? 'bg-rule/50 font-medium' 
                  : 'text-ink-muted hover:bg-rule/30 hover:text-ink'
              }`}
            >
              {doc.title}
            </button>
          ))}
          {documents.length === 0 && (
            <div className="px-4 py-8 text-center text-sm text-ink-muted flex flex-col items-center gap-2">
              <FileText className="w-6 h-6 opacity-50" />
              <p>No documents yet</p>
            </div>
          )}
        </div>
      </div>

      {/* Main Pane */}
      <div className="flex flex-col flex-1 min-w-0 h-full relative">
        {/* Toggle Sidebar Button (floats if sidebar is closed, otherwise integrated if needed. Let's put it top left in the main pane) */}
        {!sidebarOpen && (
          <button
            onClick={() => setSidebarOpen(true)}
            className="absolute top-[16px] left-[16px] z-10 p-1.5 hover:bg-rule/50 rounded transition-colors text-ink-muted hover:text-ink bg-paper focus-visible:outline-none"
            aria-label="Open sidebar"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}
        {sidebarOpen && (
          <button
            onClick={() => setSidebarOpen(false)}
            className="absolute top-[16px] left-[-32px] z-10 p-1 rounded transition-colors text-ink-muted hover:text-ink focus-visible:outline-none"
            aria-label="Close sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
        
        {children}
      </div>
    </div>
  );
}
