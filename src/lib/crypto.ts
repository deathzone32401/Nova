import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSecrets } from "@/db/schema";

let cachedKey: Buffer | null = null;

/**
 * Clave maestra de cifrado.
 * - Si existe APP_SECRET en el entorno, se usa (recomendado en producción).
 * - Si no, se genera una clave aleatoria una sola vez y se guarda en la tabla app_secrets.
 */
async function masterKey(): Promise<Buffer> {
  if (cachedKey) return cachedKey;
  const env = process.env.APP_SECRET;
  if (env && env.length >= 16) {
    cachedKey = createHash("sha256").update(env).digest();
    return cachedKey;
  }
  await db
    .insert(appSecrets)
    .values({ key: "master_key", value: randomBytes(32).toString("hex") })
    .onConflictDoNothing();
  const [row] = await db.select().from(appSecrets).where(eq(appSecrets.key, "master_key"));
  cachedKey = createHash("sha256").update(row.value).digest();
  return cachedKey;
}

export async function encryptSecret(plain: string): Promise<string> {
  const key = await masterKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64"), tag.toString("base64"), enc.toString("base64")].join(":");
}

export async function decryptSecret(payload: string): Promise<string | null> {
  try {
    const [v, iv, tag, data] = payload.split(":");
    if (v !== "v1") return null;
    const key = await masterKey();
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    const dec = Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]);
    return dec.toString("utf8");
  } catch {
    return null;
  }
}
