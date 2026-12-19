import Fastify from "fastify";
import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import { authRoutes } from "./auth/routes.ts";
import { chatRoutes } from "./chats/routes.ts";

const app = Fastify({ logger: true });

app.get("/health", async () => ({ status: "ok" }));
await app.register(cookie);
await app.register(jwt, {
  secret: process.env.JWT_SECRET!,
  cookie: { cookieName: "token", signed: false },
  sign: { expiresIn: "7d" },
});
await app.register(authRoutes, { prefix: "/auth" });
await app.register(chatRoutes, { prefix: "/chats" });

const port = Number(process.env.PORT ?? 3000);

await app.listen({ port, host: "0.0.0.0" });