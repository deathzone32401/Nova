import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { HttpError, handler, json, readJson } from "@/lib/api";
import { createSession, hashPassword, setThemeCookie } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getOrCreateSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.string().trim().min(1, "Introduce tu nombre.").max(80, "El nombre es demasiado largo."),
  email: z.string().trim().toLowerCase().pipe(z.email("Introduce un email válido.")).pipe(z.string().max(200)),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(200, "Contraseña demasiado larga."),
});

export const POST = handler(async (req: Request) => {
  const rl = rateLimit(`register:${clientIp(req)}`, 10, 60 * 60_000);
  if (!rl.ok) throw new HttpError(429, `Demasiados registros. Inténtalo en ${rl.retryAfter} s.`, "RATE_LIMIT");

  const body = schema.parse(await readJson(req));
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, body.email)).limit(1);
  if (existing) throw new HttpError(409, "Ya existe una cuenta con ese email.", "EMAIL_TAKEN");

  let user;
  try {
    [user] = await db
      .insert(users)
      .values({ name: body.name, email: body.email, passwordHash: await hashPassword(body.password) })
      .returning({ id: users.id, name: users.name, email: users.email });
  } catch {
    throw new HttpError(409, "Ya existe una cuenta con ese email.", "EMAIL_TAKEN");
  }
  const settings = await getOrCreateSettings(user.id);
  await createSession(user.id);
  await setThemeCookie(settings.theme);
  return json({ user });
});
