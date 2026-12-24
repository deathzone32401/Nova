import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { userSettings } from "@/db/schema";
import { handler, json, readJson, requireUser } from "@/lib/api";
import { setThemeCookie } from "@/lib/auth";
import { MAX_PERSONALITY_LENGTH } from "@/lib/personality";
import { getOrCreateSettings, toSettingsDTO } from "@/lib/settings";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  theme: z.enum(["dark", "light"]).optional(),
  model: z.string().trim().min(1).max(200).optional(),
  personality: z.string().max(MAX_PERSONALITY_LENGTH, "La personalidad es demasiado larga (máx. 4000 caracteres).").optional(),
  memoryEnabled: z.boolean().optional(),
});

export const GET = handler(async () => {
  const user = await requireUser();
  return json({ settings: toSettingsDTO(await getOrCreateSettings(user.id)) });
});

export const PATCH = handler(async (req: Request) => {
  const user = await requireUser();
  const body = patchSchema.parse(await readJson(req));
  await getOrCreateSettings(user.id);
  const [row] = await db
    .update(userSettings)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(userSettings.userId, user.id))
    .returning();
  if (body.theme) await setThemeCookie(body.theme);
  return json({ settings: toSettingsDTO(row) });
});
