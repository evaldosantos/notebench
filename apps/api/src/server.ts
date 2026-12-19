import Fastify from "fastify";
import { authRoutes } from "./auth/routes.ts";

const app = Fastify({ logger: true });

app.get("/health", async () => ({ status: "ok" }));
await app.register(authRoutes, { prefix: "/auth" });

const port = Number(process.env.PORT ?? 3000);

await app.listen({ port, host: "0.0.0.0" });