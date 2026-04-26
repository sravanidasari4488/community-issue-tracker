import type { Request, Response } from "express";
import { getToken } from "next-auth/jwt";

function authSecret(): string | undefined {
  return process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;
}

function secureSessionCookies(): boolean {
  const url = process.env.NEXTAUTH_URL ?? process.env.AUTH_URL;
  return Boolean(url?.startsWith("https://"));
}

export async function requireAuthenticatedUserId(req: Request, res: Response): Promise<string | null> {
  const secret = authSecret();
  if (!secret) {
    res.status(500).json({ message: "Server configuration error: missing NEXTAUTH_SECRET." });
    return null;
  }

  const token = await getToken({
    req: { headers: { cookie: req.get("cookie") ?? "" } },
    secret,
    secureCookie: secureSessionCookies(),
  });

  const userId = token?.id;
  if (typeof userId !== "string" || userId.length === 0) {
    res.status(401).json({ message: "Authentication required: invalid or missing session." });
    return null;
  }

  return userId;
}
