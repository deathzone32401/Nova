import { eq } from "drizzle-orm";
import { db } from "@/db";
import { userSettings } from "@/db/schema";
import { HttpError, handler, json, requireUser } from "@/lib/api";
import { GroqError, listGroqModels } from "@/lib/groq";
import { rateLimit } from "@/lib/rate-limit";
import { getOrCreateSettings, resolveApiKey, toSettingsDTO } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Comprueba contra la API oficial de Groq que la clave guardada funciona. */
export const POST = handler(async () => {
  const user = await requireUser();
  const rl = rateLimit(`keytest:${user.id}`, 10, 60_000);
  if (!rl.ok) throw new HttpError(429, `Demasiadas pruebas seguidas. Espera ${rl.retryAfter} s.`, "RATE_LIMIT");

  const row = await getOrCreateSettings(user.id);
  const resolved = await resolveApiKey(row);
  if (!resolved) {
    return json({ ok: false, message: "No hay ninguna API KEY configurada.", settings: toSettingsDTO(row) });
  }

  let ok = false;
  let message = "";
  try {
    const models = await listGroqModels(resolved.key);
    ok = true;
    message = `Conexión correcta con Groq. ${models.length} modelos de chat disponibles.`;
  } catch (e) {
    message =
      e instanceof GroqError
        ? e.message
        : e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")
          ? "Groq no respondió a tiempo."
          : "No se pudo comprobar la conexión.";
  }

  const [updated] = await db
    .update(userSettings)
    .set({ connectionStatus: ok ? "connected" : "error", connectionCheckedAt: new Date() })
    .where(eq(userSettings.userId, user.id))
    .returning();
  return json({ ok, message, settings: toSettingsDTO(updated) });
});
