'use client';

import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import * as Y from 'yjs';
import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { Sparkles, Loader2, CheckCircle, AlertCircle } from 'lucide-react';

interface EditorProps {
  ydoc: Y.Doc;
}

interface LocalSnapshot {
  id: string;
  label: string;
  content: object;
  createdAt: string;
  docId: string;
}

// Save snapshots to localStorage (works 100% offline, no auth needed)
function getLocalSnapshots(docId: string): LocalSnapshot[] {
  try {
    const raw = localStorage.getItem(`snapshots:${docId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalSnapshot(docId: string, snapshot: LocalSnapshot) {
  const existing = getLocalSnapshots(docId);
  existing.unshift(snapshot); // newest first
  // Keep only last 50 snapshots locally
  if (existing.length > 50) existing.splice(50);
  localStorage.setItem(`snapshots:${docId}`, JSON.stringify(existing));
}

export function DocumentEditor({ ydoc }: EditorProps) {
  const params = useParams();
  const docId = params.id as string;
  const [isSavingVersion, setIsSavingVersion] = useState(false);
  const [isAIStreaming, setIsAIStreaming] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3000);
  };

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        history: false, // Collaboration extension handles undo/redo
      }),
      Collaboration.configure({
        document: ydoc,
      }),
    ],
    editorProps: {
      attributes: {
        class: 'prose prose-zinc max-w-none min-h-[500px] focus:outline-none font-sans text-ink prose-p:leading-[1.7] prose-headings:font-serif prose-headings:text-ink',
      },
    },
  });

  const handleAIAssist = async () => {
    if (!editor) return;
    const prompt = window.prompt('What would you like the AI to write or change? (e.g. "Write an introduction about local-first sync")');
    if (!prompt) return;

    setIsAIStreaming(true);
    try {
      const context = editor.getText();
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, context }),
      });

      if (!res.body) throw new Error('No body returned from AI');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value);
        // Plain text stream — insert each chunk directly
        if (chunk) {
          editor.commands.insertContent(chunk);
        }
      }
      showToast('success', 'AI wrote your content!');
    } catch (err) {
      console.error('AI error:', err);
      showToast('error', 'AI Assistant failed. Check your GROQ_API_KEY in .env');
    } finally {
      setIsAIStreaming(false);
    }
  };

  const handleSaveVersion = async () => {
    if (!editor) return;
    setIsSavingVersion(true);
    try {
      const content = editor.getJSON();
      const label = window.prompt('Enter a label for this version (optional):', 'Saved Version');
      if (label === null) {
        setIsSavingVersion(false);
        return; // user cancelled
      }

      const snapshot: LocalSnapshot = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        label: label || 'Saved Version',
        content,
        createdAt: new Date().toISOString(),
        docId,
      };

      // 1. Always save locally first — works 100% offline, no auth needed
      saveLocalSnapshot(docId, snapshot);
      showToast('success', `Version "${snapshot.label}" saved locally ✓`);

      // 2. Dispatch event so MarginRail re-renders with new snapshot
      window.dispatchEvent(new CustomEvent('refresh-snapshots', { detail: snapshot }));

      // 3. Optionally try to persist to server (may fail if not logged in or DB not set up)
      try {
        const res = await fetch(`/api/documents/${docId}/snapshots`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content, label: snapshot.label }),
        });
        if (!res.ok) {
          console.info(`[Version] Local save succeeded. Server sync skipped (status ${res.status} — DB or auth not configured yet).`);
        } else {
          console.info('[Version] Also synced to server DB.');
        }
      } catch {
        console.info('[Version] Local save succeeded. Server unreachable — offline mode.');
      }

    } catch (err) {
      console.error('[Version] Save failed:', err);
      showToast('error', 'Failed to save version. See console.');
    } finally {
      setIsSavingVersion(false);
    }
  };

  return (
    <div className="w-full h-full pb-32 relative">
      {/* Toast notification */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg text-sm font-sans font-medium transition-all duration-300 ${
            toast.type === 'success'
              ? 'bg-ink text-paper'
              : 'bg-danger text-paper'
          }`}
        >
          {toast.type === 'success'
            ? <CheckCircle className="w-4 h-4 flex-shrink-0" />
            : <AlertCircle className="w-4 h-4 flex-shrink-0" />
          }
          {toast.message}
        </div>
      )}

      {/* Sticky formatting toolbar */}
      <div className="flex gap-2 mb-8 sticky top-0 bg-paper/90 backdrop-blur py-2 z-10 border-b border-rule justify-between items-center">
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => editor?.chain().focus().toggleBold().run()}
            disabled={!editor?.can().chain().focus().toggleBold().run()}
            className={`px-2 py-1 rounded text-sm font-sans focus-visible:outline-none ${editor?.isActive('bold') ? 'bg-rule text-ink' : 'text-ink-muted hover:bg-rule/50 hover:text-ink'}`}
          >
            Bold
          </button>
          <button
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            disabled={!editor?.can().chain().focus().toggleItalic().run()}
            className={`px-2 py-1 rounded text-sm font-sans focus-visible:outline-none ${editor?.isActive('italic') ? 'bg-rule text-ink' : 'text-ink-muted hover:bg-rule/50 hover:text-ink'}`}
          >
            Italic
          </button>
          <button
            onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
            className={`px-2 py-1 rounded text-sm font-sans focus-visible:outline-none ${editor?.isActive('heading', { level: 1 }) ? 'bg-rule text-ink' : 'text-ink-muted hover:bg-rule/50 hover:text-ink'}`}
          >
            H1
          </button>
          <button
            onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
            className={`px-2 py-1 rounded text-sm font-sans focus-visible:outline-none ${editor?.isActive('heading', { level: 2 }) ? 'bg-rule text-ink' : 'text-ink-muted hover:bg-rule/50 hover:text-ink'}`}
          >
            H2
          </button>
          <button
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
            className={`px-2 py-1 rounded text-sm font-sans focus-visible:outline-none ${editor?.isActive('bulletList') ? 'bg-rule text-ink' : 'text-ink-muted hover:bg-rule/50 hover:text-ink'}`}
          >
            Bullet List
          </button>

          <div className="w-px h-6 bg-rule mx-2 self-center" />

          <button
            onClick={handleAIAssist}
            disabled={isAIStreaming}
            className="flex items-center gap-1.5 px-2 py-1 rounded text-sm font-sans font-medium text-sync-blue hover:bg-sync-blue/10 focus-visible:outline-none transition-colors disabled:opacity-50"
          >
            {isAIStreaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            AI Assist
          </button>
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleSaveVersion}
            disabled={isSavingVersion}
            className="px-3 py-1.5 rounded text-sm font-sans font-medium bg-history-amber text-paper hover:bg-history-amber/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-history-amber focus-visible:ring-offset-2 focus-visible:ring-offset-paper transition-colors disabled:opacity-60"
          >
            {isSavingVersion ? 'Saving...' : 'Save Version'}
          </button>
        </div>
      </div>

      <EditorContent editor={editor} />
    </div>
  );
}
