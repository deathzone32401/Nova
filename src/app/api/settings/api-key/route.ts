import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { userSettings } from "@/db/schema";
import { handler, json, readJson, requireUser } from "@/lib/api";
import { encryptSecret } from "@/lib/crypto";
import { getOrCreateSettings, toSettingsDTO } from "@/lib/settings";

export const dynamic = "force-dynamic";

const schema = z.object({
  provider: z.literal("groq").optional(),
  apiKey: z
    .string()
    .trim()
    .min(20, "La API KEY es demasiado corta.")
    .max(300, "La API KEY es demasiado larga.")
    .regex(/^gsk_[A-Za-z0-9_-]+$/, "Una API KEY de Groq empieza por «gsk_» y no contiene espacios."),
});

/** Guarda (o sustituye) la API KEY cifrada en el servidor. Nunca se devuelve en claro. */
export const PUT = handler(async (req: Request) => {
  const user = await requireUser();
  const { apiKey } = schema.parse(await readJson(req));
  await getOrCreateSettings(user.id);
  const [row] = await db
    .update(userSettings)
    .set({
      apiKeyEncrypted: await encryptSecret(apiKey),
      apiKeyLast4: apiKey.slice(-4),
      connectionStatus: "unknown",
      connectionCheckedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(userSettings.userId, user.id))
    .returning();
  return json({ settings: toSettingsDTO(row) });
});

export const DELETE = handler(async () => {
  const user = await requireUser();
  await getOrCreateSettings(user.id);
  const [row] = await db
    .update(userSettings)
    .set({
      apiKeyEncrypted: null,
      apiKeyLast4: null,
      connectionStatus: "unknown",
      connectionCheckedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(userSettings.userId, user.id))
    .returning();
  return json({ settings: toSettingsDTO(row) });
});
