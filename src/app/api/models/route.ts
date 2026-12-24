import { handler, json, requireUser } from "@/lib/api";
import { listGroqModels } from "@/lib/groq";
import { FALLBACK_MODELS, toModelInfo } from "@/lib/models";
import { getOrCreateSettings, resolveApiKey } from "@/lib/settings";

export const dynamic = "force-dynamic";

const cache = new Map<string, { at: number; ids: string[] }>();
const TTL = 5 * 60_000;

export const GET = handler(async () => {
  const user = await requireUser();
  const settings = await getOrCreateSettings(user.id);
  const resolved = await resolveApiKey(settings);

  if (!resolved) {
    return json({ models: FALLBACK_MODELS, source: "fallback", selected: settings.model });
  }

  const cacheKey = `${user.id}:${resolved.key.slice(-8)}`;
  const cached = cache.get(cacheKey);
  let ids: string[] | null = cached && Date.now() - cached.at < TTL ? cached.ids : null;
  if (!ids) {
    try {
      ids = await listGroqModels(resolved.key);
      cache.set(cacheKey, { at: Date.now(), ids });
    } catch {
      return json({ models: FALLBACK_MODELS, source: "fallback", selected: settings.model });
    }
  }
  return json({ models: ids.map(toModelInfo), source: "groq", selected: settings.model });
});
