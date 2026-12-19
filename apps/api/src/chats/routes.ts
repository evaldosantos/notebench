import type Anthropic from "@anthropic-ai/sdk";
import { and, asc, desc, eq } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { requireUser } from "../auth/session.ts";
import { anthropic, model, fastModel } from "../claude.ts";
import { db } from "../db/client.ts";
import { chats, messages, type MessageContent } from "../db/schema.ts";

type ChatParams = { id: string };
type SendMessageBody = { text: string };

const SYSTEM_PROMPT = "You are a helpful assistant. Answer clearly and concisely.";

const chatParamsSchema = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "string", format: "uuid" } },
} as const;

function toContentParams(blocks: Anthropic.Messages.ContentBlock[]): MessageContent {
  return blocks.flatMap((block) =>
    block.type === "text" ? [{ type: "text" as const, text: block.text }] : [],
  );
}

async function findChat(userId: string, chatId: string) {
  const [chat] = await db
    .select()
    .from(chats)
    .where(and(eq(chats.id, chatId), eq(chats.userId, userId)));
  return chat;
}

async function generateTitle(text: string) {
  const response = await anthropic.messages.create({
    model: fastModel,
    max_tokens: 30,
    system:
      "Write a short title, at most six words, for a conversation that starts with the user's message. Reply with the title only, without quotes or trailing punctuation.",
    messages: [{ role: "user", content: text }],
  });

  const block = response.content.find(
    (item): item is Anthropic.Messages.TextBlock => item.type === "text",
  );
  return block?.text.trim().slice(0, 80) || null;
}

export const chatRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireUser);

  app.get("/", async (request) =>
    db
      .select({ id: chats.id, title: chats.title, updatedAt: chats.updatedAt })
      .from(chats)
      .where(eq(chats.userId, request.user.sub))
      .orderBy(desc(chats.updatedAt)),
  );

  app.post("/", async (request, reply) => {
    const [chat] = await db.insert(chats).values({ userId: request.user.sub }).returning();
    return reply.code(201).send(chat);
  });

  app.get<{ Params: ChatParams }>(
    "/:id",
    { schema: { params: chatParamsSchema } },
    async (request, reply) => {
      const chat = await findChat(request.user.sub, request.params.id);
      if (!chat) return reply.code(404).send({ error: "Chat not found" });

      const history = await db
        .select()
        .from(messages)
        .where(eq(messages.chatId, chat.id))
        .orderBy(asc(messages.createdAt));

      return { ...chat, messages: history };
    },
  );

  app.post<{ Params: ChatParams; Body: SendMessageBody }>(
    "/:id/messages",
    {
      schema: {
        params: chatParamsSchema,
        body: {
          type: "object",
          required: ["text"],
          properties: { text: { type: "string", minLength: 1, maxLength: 20000 } },
        },
      },
    },
    async (request, reply) => {
      const chat = await findChat(request.user.sub, request.params.id);
      if (!chat) return reply.code(404).send({ error: "Chat not found" });

      const history = await db
        .select({ role: messages.role, content: messages.content })
        .from(messages)
        .where(eq(messages.chatId, chat.id))
        .orderBy(asc(messages.createdAt));

      const sentAt = new Date();
      const userContent: MessageContent = [{ type: "text", text: request.body.text }];

      const [response, title] = await Promise.all([
        anthropic.messages.create({
          model,
          max_tokens: 4096,
          system: SYSTEM_PROMPT,
          messages: [...history, { role: "user", content: userContent }],
        }),
        chat.title ? null : generateTitle(request.body.text).catch(() => null),
      ]);

      const assistantMessage = await db.transaction(async (tx) => {
        await tx
          .insert(messages)
          .values({ chatId: chat.id, role: "user", content: userContent, createdAt: sentAt });
        const [inserted] = await tx
          .insert(messages)
          .values({
            chatId: chat.id,
            role: "assistant",
            content: toContentParams(response.content),
            usage: response.usage,
          })
          .returning();
        await tx
          .update(chats)
          .set({ updatedAt: new Date(), ...(title ? { title } : {}) })
          .where(eq(chats.id, chat.id));
        return inserted;
      });

      return assistantMessage;
    },
  );
};