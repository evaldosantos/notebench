import type { FastifyRequest } from "fastify";

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { sub: string };
    user: { sub: string };
  }
}

export async function requireUser(request: FastifyRequest) {
  await request.jwtVerify();
}