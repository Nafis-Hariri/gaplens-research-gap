import { pgTable, uuid, text, timestamp, index, bigint, integer, jsonb, uniqueIndex } from "drizzle-orm/pg-core";

// ─────────────────────────────────────────────────────────────────────────────
// SYSTEM TABLE — managed by the scaffold. Do not redefine or drop auth columns.
// ─────────────────────────────────────────────────────────────────────────────
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"),
  name: text("name"),
  role: text("role").notNull().default("user"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// SYSTEM TABLE — written by server/_core/storage.ts. Do not redefine.
export const files = pgTable(
  "files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull().unique(),
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    size: bigint("size", { mode: "number" }).notNull(),
    contentType: text("content_type"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("files_owner_idx").on(t.ownerId), index("files_created_idx").on(t.createdAt)],
);

// ─────────────────────────────────────────────────────────────────────────────
// BUSINESS TABLES
// ─────────────────────────────────────────────────────────────────────────────

/** One research-gap analysis owned by one user. */
export const analyses = pgTable(
  "analyses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    field: text("field").notNull(),
    researchType: text("research_type").notNull(),
    scopeNote: text("scope_note"),
    opportunityScore: integer("opportunity_score").notNull(),
    verdict: text("verdict").notNull(),
    /** Full heuristic payload: picos, gaps[7], questions, noveltyAngles, searchStrings, methods, risks, keywords */
    result: jsonb("result").notNull(),
    /** Merged three-source bibliometric snapshot */
    bibliometrics: jsonb("bibliometrics").notNull(),
    /** Per-source status: ok | partial | timeout | rate_limited | forbidden | error | not_configured */
    sourceStatus: jsonb("source_status").notNull(),
    /** Sources that actually contributed data */
    sourcesUsed: text("sources_used").array().notNull(),
    /** 'full' (>=2 sources) | 'heuristic-only' */
    scoreBasis: text("score_basis").notNull(),
    engineVersion: text("engine_version").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("analyses_owner_idx").on(t.ownerId),
    index("analyses_created_idx").on(t.createdAt),
  ],
);

/**
 * Legacy scaffold table. Kept in the schema so drizzle-kit does not read its
 * absence as a rename of another table; the app does not use it.
 */
export const items = pgTable(
  "items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    notes: text("notes"),
    coverUrl: text("cover_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("items_owner_idx").on(t.ownerId)],
);

/**
 * One-time email-verification tokens. Raw tokens are never stored — only their
 * SHA-256 hex. An account is "verified" once it has a row here with `used_at`
 * set, so the `users` system table stays untouched. Re-issuing deletes only
 * UNUSED rows, keeping prior verifications intact.
 */
export const emailVerifications = pgTable(
  "email_verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("email_verifications_token_hash_uq").on(t.tokenHash),
    index("email_verifications_user_idx").on(t.userId),
  ],
);

/**
 * Global cache for third-party bibliometric responses. Not user data — its only
 * purpose is to avoid burning OpenAlex / Semantic Scholar quota on a repeated query.
 */
export const sourceCache = pgTable(
  "source_cache",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cacheKey: text("cache_key").notNull(),
    source: text("source").notNull(),
    payload: jsonb("payload").notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("source_cache_key_uq").on(t.cacheKey)],
);
