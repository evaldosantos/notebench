import type { FastifyPluginAsync } from "fastify";
import { db } from "../db/client.ts";
import { users } from "../db/schema.ts";
import { hashPassword } from "./password.ts";

type SignupBody = { email: string; name: string; password: string };

export const authRoutes: FastifyPluginAsync = async (app) => {
  app.post<{ Body: SignupBody }>(
    "/signup",
    {
      schema: {
        body: {
          type: "object",
          required: ["email", "name", "password"],
          properties: {
            email: { type: "string", format: "email", maxLength: 254 },
            name: { type: "string", minLength: 1, maxLength: 100 },
            password: { type: "string", minLength: 8, maxLength: 128 },
          },
        },
      },
    },
    async (request, reply) => {
      const { email, name, password } = request.body;

      const [user] = await db
        .insert(users)
        .values({
          email: email.trim().toLowerCase(),
          name: name.trim(),
          passwordHash: await hashPassword(password),
        })
        .onConflictDoNothing({ target: users.email })
        .returning({ id: users.id, email: users.email, name: users.name });

      if (!user) {
        return reply.code(409).send({ error: "Email already registered" });
      }

      return reply.code(201).send(user);
    },
  );
};