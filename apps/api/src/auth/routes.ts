import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { eq } from "drizzle-orm";
import { hashPassword, verifyPassword } from "./password.ts";
import { requireUser } from "./session.ts";
import { db } from "../db/client.ts";
import { users } from "../db/schema.ts";

type LoginBody = { email: string; password: string };

type SignupBody = { email: string; name: string; password: string };

const SESSION_MAX_AGE = 60 * 60 * 24 * 7;

async function startSession(reply: FastifyReply, userId: string) {
  const token = await reply.jwtSign({ sub: userId });
  reply.setCookie("token", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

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

      await startSession(reply, user.id);
      return reply.code(201).send(user);
    },
  );

  app.post<{ Body: LoginBody }>(
    "/login",
    {
      schema: {
        body: {
          type: "object",
          required: ["email", "password"],
          properties: {
            email: { type: "string", maxLength: 254 },
            password: { type: "string", maxLength: 128 },
          },
        },
      },
    },
    async (request, reply) => {
      const email = request.body.email.trim().toLowerCase();
      const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

      if (!user || !(await verifyPassword(request.body.password, user.passwordHash))) {
        return reply.code(401).send({ error: "Invalid email or password" });
      }

      await startSession(reply, user.id);
      return reply.send({ id: user.id, email: user.email, name: user.name });
    },
  );

  app.get("/me", { preHandler: requireUser }, async (request, reply) => {
    const [user] = await db
      .select({ id: users.id, email: users.email, name: users.name })
      .from(users)
      .where(eq(users.id, request.user.sub))
      .limit(1);

    if (!user) {
      return reply.code(401).send({ error: "Unauthorized" });
    }

    return user;
  });

  app.post("/logout", async (_request, reply) => {
    return reply.clearCookie("token", { path: "/" }).code(204).send();
  });
};