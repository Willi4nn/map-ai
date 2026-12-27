// src/db/schema.ts
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgPolicy,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

export const nodeStatus = pgEnum("node_status", [
  "new",
  "learning",
  "mastered",
]);
export const contentKind = pgEnum("content_kind", [
  "lesson",
  "examples",
  "quiz",
]);
export const messageRole = pgEnum("message_role", ["user", "assistant"]);

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

// Dono da linha: vale para ler e para escrever.
const ownerOnly = (table: string, userId: AnyPgColumn) =>
  pgPolicy(`${table}_owner`, {
    for: "all",
    to: authenticatedRole,
    using: sql`${authUid} = ${userId}`,
    withCheck: sql`${authUid} = ${userId}`,
  });

// Restritiva: quem ativou MFA só passa com sessão aal2.
const mfaRequired = (table: string) =>
  pgPolicy(`${table}_mfa`, {
    as: "restrictive",
    for: "all",
    to: authenticatedRole,
    using: sql`(select private.mfa_satisfied())`,
  });

export const maps = pgTable.withRLS(
  "maps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .default(sql`auth.uid()`)
      .references(() => authUsers.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    topic: text("topic").notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique("maps_id_user_key").on(t.id, t.userId),
    index("maps_user_updated_idx").on(t.userId, t.updatedAt.desc()),
    check("maps_topic_len", sql`char_length(${t.topic}) between 2 and 500`),
    ownerOnly("maps", t.userId),
    mfaRequired("maps"),
  ],
);

export const nodes = pgTable.withRLS(
  "nodes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    mapId: uuid("map_id").notNull(),
    userId: uuid("user_id").notNull().default(sql`auth.uid()`),
    parentId: uuid("parent_id"),
    title: text("title").notNull(),
    summary: text("summary").notNull().default(""),
    depth: smallint("depth").notNull().default(0),
    position: smallint("position").notNull().default(0),
    status: nodeStatus("status").notNull().default("new"),
    reviewAt: timestamp("review_at", { withTimezone: true }),
    // Em que intervalo da revisão o galho está. A conta fica em src/lib/review.ts.
    reviewStep: smallint("review_step").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    unique("nodes_id_map_key").on(t.id, t.mapId),
    unique("nodes_id_user_key").on(t.id, t.userId),
    // O galho só pode apontar para mapa do mesmo dono e para pai do mesmo mapa.
    foreignKey({
      name: "nodes_map_fk",
      columns: [t.mapId, t.userId],
      foreignColumns: [maps.id, maps.userId],
    }).onDelete("cascade"),
    foreignKey({
      name: "nodes_parent_fk",
      columns: [t.parentId, t.mapId],
      foreignColumns: [t.id, t.mapId],
    }).onDelete("cascade"),
    uniqueIndex("nodes_one_root_idx")
      .on(t.mapId)
      .where(sql`${t.parentId} is null`),
    index("nodes_map_idx").on(t.mapId, t.parentId, t.position),
    index("nodes_review_idx").on(t.userId, t.reviewAt),
    check("nodes_depth", sql`${t.depth} between 0 and 12`),
    ownerOnly("nodes", t.userId),
    mfaRequired("nodes"),
  ],
);

export const nodeContents = pgTable.withRLS(
  "node_contents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nodeId: uuid("node_id").notNull(),
    userId: uuid("user_id").notNull().default(sql`auth.uid()`),
    kind: contentKind("kind").notNull(),
    body: jsonb("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("node_contents_node_kind_key").on(t.nodeId, t.kind),
    foreignKey({
      name: "node_contents_node_fk",
      columns: [t.nodeId, t.userId],
      foreignColumns: [nodes.id, nodes.userId],
    }).onDelete("cascade"),
    ownerOnly("node_contents", t.userId),
    mfaRequired("node_contents"),
  ],
);

export const nodeMessages = pgTable.withRLS(
  "node_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nodeId: uuid("node_id").notNull(),
    userId: uuid("user_id").notNull().default(sql`auth.uid()`),
    role: messageRole("role").notNull(),
    content: text("content").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("node_messages_node_idx").on(t.nodeId, t.createdAt),
    foreignKey({
      name: "node_messages_node_fk",
      columns: [t.nodeId, t.userId],
      foreignColumns: [nodes.id, nodes.userId],
    }).onDelete("cascade"),
    ownerOnly("node_messages", t.userId),
    mfaRequired("node_messages"),
  ],
);

// Só a função private.consume_quota escreve aqui: RLS ligado e nenhuma policy de escrita.
export const usageWindows = pgTable.withRLS(
  "usage_windows",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    bucket: text("bucket").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    used: integer("used").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.bucket, t.windowStart] }),
    pgPolicy("usage_windows_read_own", {
      for: "select",
      to: authenticatedRole,
      using: sql`${authUid} = ${t.userId}`,
    }),
  ],
);
