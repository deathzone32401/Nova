import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { userSettings } from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";
import type { SettingsDTO } from "@/lib/types";

export type SettingsRow = typeof userSettings.$inferSelect;

export async function getOrCreateSettings(userId: string): Promise<SettingsRow> {
  await db.insert(userSettings).values({ userId }).onConflictDoNothing();
  const [row] = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
  return row;
}

/**
 * Obtiene la API KEY efectiva: primero la del usuario (cifrada en la base de datos)
 * y, si no existe, la variable de entorno GROQ_API_KEY del servidor.
 */
export async function resolveApiKey(row: SettingsRow): Promise<{ key: string; source: "user" | "env" } | null> {
  if (row.apiKeyEncrypted) {
    const key = await decryptSecret(row.apiKeyEncrypted);
    if (key) return { key, source: "user" };
  }
  const env = process.env.GROQ_API_KEY?.trim();
  if (env) return { key: env, source: "env" };
  return null;
}

export function toSettingsDTO(row: SettingsRow): SettingsDTO {
  const envAvailable = !!process.env.GROQ_API_KEY?.trim();
  const hasUserKey = !!row.apiKeyEncrypted;
  return {
    theme: row.theme === "light" ? "light" : "dark",
    provider: "groq",
    model: row.model,
    personality: row.personality,
    memoryEnabled: row.memoryEnabled,
    hasKey: hasUserKey || envAvailable,
    keyMask: hasUserKey ? `gsk_••••••••••••${row.apiKeyLast4 ?? ""}` : null,
    keySource: hasUserKey ? "user" : envAvailable ? "env" : "none",
    envKeyAvailable: envAvailable,
    connectionStatus:
      row.connectionStatus === "connected" || row.connectionStatus === "error" ? row.connectionStatus : "unknown",
    connectionCheckedAt: row.connectionCheckedAt ? row.connectionCheckedAt.toISOString() : null,
  };
}
