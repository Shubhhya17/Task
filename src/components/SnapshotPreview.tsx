'use client';

import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';

interface SnapshotPreviewProps {
  content: string | object;
}

export function SnapshotPreview({ content }: SnapshotPreviewProps) {
  const editor = useEditor({
    extensions: [StarterKit],
    content: content,
    editable: false, // PREVIEW is always read-only
    editorProps: {
      attributes: {
        class: 'prose prose-zinc max-w-none min-h-[500px] focus:outline-none font-sans text-ink prose-p:leading-[1.7] prose-headings:font-serif prose-headings:text-ink opacity-80',
      },
    },
  });

  return (
    <div className="w-full h-full pb-32">
      <div className="mb-8 border-b border-rule pb-4 flex justify-between items-center">
        <h2 className="font-serif text-xl text-ink">Read-Only Preview</h2>
        <span className="text-xs font-mono text-history-amber bg-history-amber/10 px-2 py-1 rounded">
          SNAPSHOT
        </span>
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
