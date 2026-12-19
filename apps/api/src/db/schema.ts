import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type Anthropic from "@anthropic-ai/sdk";

export type MessageRole = "user" | "assistant";
export type MessageContent = Anthropic.Messages.ContentBlockParam[];
export type MessageUsage = Anthropic.Messages.Usage;

export const users = pgTable("users", {
  id: uuid().primaryKey().defaultRandom(),
  email: text().notNull().unique(),
  name: text().notNull(),
  passwordHash: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const chats = pgTable(
  "chats",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("chats_user_id_updated_at_idx").on(table.userId, table.updatedAt.desc())],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid().primaryKey().defaultRandom(),
    chatId: uuid()
      .notNull()
      .references(() => chats.id, { onDelete: "cascade" }),
    role: text().$type<MessageRole>().notNull(),
    content: jsonb().$type<MessageContent>().notNull(),
    usage: jsonb().$type<MessageUsage>(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("messages_chat_id_created_at_idx").on(table.chatId, table.createdAt)],
);