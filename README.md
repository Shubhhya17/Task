# Local-First Document Editor

A high-performance, real-time collaborative document editor built with a local-first architecture. This means the editor loads instantly from local storage, works completely offline, and automatically syncs with other users when a network connection is available without ever losing data.

---

## 🛠️ Third-Party Libraries & SDKs

The application is built on a modern, highly-scalable tech stack:

### Core Framework
- **[Next.js (App Router)](https://nextjs.org/)**: The core React framework used for server-side rendering, API routes, and routing.
- **[TypeScript](https://www.typescriptlang.org/)**: Provides strict static typing across the entire full-stack application.

### Editor & Real-Time Sync (CRDTs)
- **[TipTap](https://tiptap.dev/)**: A headless, extendable rich-text editor based on ProseMirror. We use `@tiptap/starter-kit` and `@tiptap/extension-collaboration` for the UI.
- **[Yjs](https://yjs.dev/)**: The underlying CRDT (Conflict-free Replicated Data Type) engine that guarantees eventual consistency across multiple concurrent editors without centralized locking.
- **[y-indexeddb](https://github.com/yjs/y-indexeddb)**: Yjs provider that seamlessly stores all document updates locally in the browser's IndexedDB.
- **[y-websocket](https://github.com/yjs/y-websocket)**: The network provider connecting the local Yjs document to our custom Node.js WebSocket server.

### Database & ORM
- **[Prisma ORM](https://www.prisma.io/)**: Type-safe database client and schema migration tool.
- **[MySQL](https://www.mysql.com/)**: The primary relational database storing user data, document metadata, and compacted binary Yjs updates.

### Authentication & Security
- **[Auth.js (NextAuth v5)](https://authjs.dev/)**: Handles secure cookie-based JWT sessions. Configured with a custom Credentials provider.
- **[bcryptjs](https://www.npmjs.com/package/bcryptjs)**: Used to securely hash and verify user passwords before saving them to MySQL.
- **[Zod](https://zod.dev/)**: Schema validation library used to strictly validate all incoming API payloads.

### AI Integration
- **[Vercel AI SDK](https://sdk.vercel.ai/docs)** (`ai`, `@ai-sdk/openai`): A unified framework for streaming AI responses.
- **[Groq API](https://console.groq.com/)**: Ultra-fast LLM inference engine running the Llama 3 model to power the inline writing assistant.

### Styling & UI
- **[Tailwind CSS](https://tailwindcss.com/)**: Utility-first CSS framework used for all styling.
- **[Lucide React](https://lucide.dev/)**: Beautiful, consistent SVG icons.

---

## 🏗️ Project Structure

```text
/
├── prisma/
│   └── schema.prisma         # Database models (User, Document, Snapshots)
├── server/
│   └── ws-server.ts          # Standalone Node.js WebSocket server for Yjs sync
├── src/
│   ├── app/                  # Next.js App Router pages and API routes
│   │   ├── api/              # Backend REST API routes
│   │   ├── documents/        # Main editor application routes
│   │   ├── login/            # Authentication pages
│   │   └── signup/
│   ├── components/           # Reusable React UI components (Editor, MarginRail)
│   ├── lib/                  # Utilities (Prisma client, Zod schemas, Tenant Isolation)
│   ├── auth.ts               # NextAuth setup with Prisma Credentials
│   ├── auth.config.ts        # NextAuth Edge-compatible config & Middleware logic
│   └── middleware.ts         # Route protection using Auth.js
└── README.md
```

---

## 📡 API Reference

The backend exposes several Next.js Route Handlers. All protected routes use NextAuth sessions and the Tenant Isolation helper to ensure users can only access their own data.

### Authentication
- `POST /api/auth/register` - Hashes a password and creates a new User in the database.
- `GET/POST /api/auth/[...nextauth]` - NextAuth endpoints for signing in, signing out, and session management.

### Documents
- `GET /api/documents` - Lists all documents the current user has access to.
- `POST /api/documents` - Creates a new document and assigns the user as the `OWNER`.
- `GET /api/documents/[id]` - Fetches document metadata.
- `POST /api/documents/[id]/operations` - Legacy endpoint for manual batch operations (largely superseded by Yjs websockets).

### Version History
- `GET /api/documents/[id]/snapshots` - Retrieves a list of saved historical versions for the Margin Rail.
- `POST /api/documents/[id]/snapshots` - Captures the current TipTap JSON state and saves it as a named historical version.

### AI Assistant
- `POST /api/ai/assist` - Streams a response from Groq's Llama 3 model based on the editor's current context.

---

## ⚙️ How It Works (The CRDT Sync Flow)

This application diverges from traditional CRUD apps. Instead of saving "the text" to a database when the user clicks save, the app behaves as follows:

1. **Local-First Initialization**: When you open `/documents/[id]`, the `useDocumentSync` hook creates a local `Y.Doc`. It instantly pulls the entire document history from the browser's IndexedDB. You can start typing immediately without waiting for a network request.
2. **WebSocket Connection**: In the background, the app attempts to connect to `ws-server.ts`. 
3. **State Vector Sync**: Once connected, the client sends a mathematically concise "State Vector" to the server (essentially saying *"I know about all edits up to timestamp X"*). The server replies only with the missing edits.
4. **Conflict Resolution**: If two users edit the same paragraph at the same time, Yjs uses CRDT algorithms to seamlessly merge the characters. No locking or "conflict resolution" dialogs are needed.
5. **Database Compaction**: The Node.js WebSocket server periodically listens to changes and saves the binary Yjs updates to the MySQL database (`DocumentUpdate` table). To prevent the database from growing infinitely, the server occasionally compacts thousands of small keystrokes into a single optimized binary blob.
