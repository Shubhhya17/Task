import { z } from 'zod';

// ─── Operation Schema ─────────────────────────────────────────────────────────
// An operation represents a single atomic edit. Strict validation prevents
// malformed data from ever reaching the database.

export const operationSchema = z.object({
  type: z.enum(['insert', 'delete', 'format', 'heading', 'list']),
  content: z.string().max(10000, 'Content too long').optional(),
  // Position bounds: must be non-negative integers
  position: z
    .object({
      from: z.number().int().min(0, 'Position must be non-negative'),
      to: z.number().int().min(0, 'Position must be non-negative'),
    })
    .optional(),
  attributes: z.record(z.string(), z.unknown()).optional(),
  clientTimestamp: z.string().datetime({ message: 'clientTimestamp must be ISO 8601' }),
});

export type OperationInput = z.infer<typeof operationSchema>;

// ─── Batch Operations Schema ──────────────────────────────────────────────────
// CRITICAL RULES enforced here:
// 1. Max 500 operations per batch — prevents runaway batch sizes.
// 2. Every item must pass the strict operationSchema — no silent drops.

export const batchOperationsSchema = z.object({
  operations: z
    .array(operationSchema)
    .min(1, 'Batch must contain at least one operation')
    .max(500, 'Batch cannot exceed 500 operations'),
});

// ─── Document Create Schema ───────────────────────────────────────────────────

export const createDocumentSchema = z.object({
  title: z.string().min(1).max(255).optional(),
});

// ─── Snapshot Schema ──────────────────────────────────────────────────────────

export const createSnapshotSchema = z.object({
  content: z.record(z.string(), z.unknown()),
  label: z.string().max(255).optional(),
});
