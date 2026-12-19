import type Anthropic from "@anthropic-ai/sdk";
import { and, asc, eq } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { requireUser } from "../auth/session.ts";
import { anthropic, model } from "../claude.ts";
import { db } from "../db/client.ts";
import { chats, messages, type MessageContent } from "../db/schema.ts";

type SendMessageBody = { text: string };

function toContentParams(blocks: Anthropic.Messages.ContentBlock[]): MessageContent {
  return blocks.flatMap((block) =>
    block.type === "text" ? [{ type: "text" as const, text: block.text }] : [],
  );
}

export const chatRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireUser);

  app.post("/", async (request, reply) => {
    const [chat] = await db.insert(chats).values({ userId: request.user.sub }).returning();
    return reply.code(201).send(chat);
  });

  app.post<{ Params: { id: string }; Body: SendMessageBody }>(
    "/:id/messages",
    {
      schema: {
        params: {
          type: "object",
          properties: { id: { type: "string", format: "uuid" } },
        },
        body: {
          type: "object",
          required: ["text"],
          properties: { text: { type: "string", minLength: 1, maxLength: 20000 } },
        },
      },
    },
    async (request, reply) => {
      const [chat] = await db
        .select()
        .from(chats)
        .where(and(eq(chats.id, request.params.id), eq(chats.userId, request.user.sub)));
      if (!chat) return reply.code(404).send({ error: "Chat not found" });

      const history = await db
        .select({ role: messages.role, content: messages.content })
        .from(messages)
        .where(eq(messages.chatId, chat.id))
        .orderBy(asc(messages.createdAt));

      const sentAt = new Date();
      const userContent: MessageContent = [{ type: "text", text: request.body.text }];

      const response = await anthropic.messages.create({
        model,
        max_tokens: 4096,
        messages: [...history, { role: "user", content: userContent }],
      });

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
        await tx.update(chats).set({ updatedAt: new Date() }).where(eq(chats.id, chat.id));
        return inserted;
      });

      return assistantMessage;
    },
  );
};