import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { HttpError, handler, json, readJson, requireUser } from "@/lib/api";
import { destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const patchSchema = z
  .object({
    name: z.string().trim().min(1, "Introduce un nombre.").max(80, "El nombre es demasiado largo.").optional(),
    currentPassword: z.string().max(200).optional(),
    newPassword: z.string().min(8, "La nueva contraseña debe tener al menos 8 caracteres.").max(200).optional(),
  })
  .refine((v) => !v.newPassword || !!v.currentPassword, { message: "Introduce tu contraseña actual." });

export const PATCH = handler(async (req: Request) => {
  const user = await requireUser();
  const body = patchSchema.parse(await readJson(req));
  const update: Partial<typeof users.$inferInsert> = {};
  if (body.name) update.name = body.name;
  if (body.newPassword) {
    const rl = rateLimit(`pwchange:${user.id}`, 5, 15 * 60_000);
    if (!rl.ok) throw new HttpError(429, "Demasiados intentos. Espera unos minutos.", "RATE_LIMIT");
    const [row] = await db.select().from(users).where(eq(users.id, user.id));
    if (!(await verifyPassword(body.currentPassword!, row.passwordHash))) {
      throw new HttpError(403, "La contraseña actual no es correcta.", "BAD_CREDENTIALS");
    }
    update.passwordHash = await hashPassword(body.newPassword);
  }
  if (Object.keys(update).length === 0) throw new HttpError(400, "No hay cambios que guardar.");
  const [row] = await db.update(users).set(update).where(eq(users.id, user.id)).returning();
  return json({ user: { id: row.id, name: row.name, email: row.email } });
});

const deleteSchema = z.object({ password: z.string().min(1, "Introduce tu contraseña.").max(200) });

/** Elimina la cuenta y todos sus datos (conversaciones, ajustes, clave API cifrada). */
export const DELETE = handler(async (req: Request) => {
  const user = await requireUser();
  const { password } = deleteSchema.parse(await readJson(req));
  const rl = rateLimit(`acctdel:${user.id}`, 5, 15 * 60_000);
  if (!rl.ok) throw new HttpError(429, "Demasiados intentos. Espera unos minutos.", "RATE_LIMIT");
  const [row] = await db.select().from(users).where(eq(users.id, user.id));
  if (!(await verifyPassword(password, row.passwordHash))) {
    throw new HttpError(403, "La contraseña no es correcta.", "BAD_CREDENTIALS");
  }
  await db.delete(users).where(eq(users.id, user.id));
  await destroySession();
  return json({ ok: true });
});
