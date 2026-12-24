import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { HttpError, handler, json, readJson } from "@/lib/api";
import { createSession, dummyCompare, setThemeCookie, verifyPassword } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getOrCreateSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const schema = z.object({
  email: z.string().trim().toLowerCase().min(1, "Introduce tu email.").max(200),
  password: z.string().min(1, "Introduce tu contraseña.").max(200),
});

export const POST = handler(async (req: Request) => {
  const body = schema.parse(await readJson(req));
  const rl = rateLimit(`login:${clientIp(req)}:${body.email}`, 8, 15 * 60_000);
  if (!rl.ok) {
    throw new HttpError(429, `Demasiados intentos. Espera ${Math.ceil(rl.retryAfter / 60)} min e inténtalo de nuevo.`, "RATE_LIMIT");
  }

  const [user] = await db.select().from(users).where(eq(users.email, body.email)).limit(1);
  if (!user) {
    await dummyCompare(body.password);
    throw new HttpError(401, "Email o contraseña incorrectos.", "BAD_CREDENTIALS");
  }
  if (!(await verifyPassword(body.password, user.passwordHash))) {
    throw new HttpError(401, "Email o contraseña incorrectos.", "BAD_CREDENTIALS");
  }
  const settings = await getOrCreateSettings(user.id);
  await createSession(user.id);
  await setThemeCookie(settings.theme);
  return json({ user: { id: user.id, name: user.name, email: user.email } });
});
