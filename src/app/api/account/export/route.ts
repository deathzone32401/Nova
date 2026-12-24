import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { handler, requireUser } from "@/lib/api";
import { getOrCreateSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Exporta todos los datos del usuario en JSON (sin la API KEY). */
export const GET = handler(async () => {
  const user = await requireUser();
  const settings = await getOrCreateSettings(user.id);
  const convs = await db.select().from(conversations).where(eq(conversations.userId, user.id)).orderBy(desc(conversations.updatedAt));
  const result = [];
  for (const c of convs) {
    const msgs = await db
      .select({ role: messages.role, content: messages.content, model: messages.model, createdAt: messages.createdAt })
      .from(messages)
      .where(eq(messages.conversationId, c.id))
      .orderBy(asc(messages.seq));
    result.push({ id: c.id, title: c.title, createdAt: c.createdAt, updatedAt: c.updatedAt, messages: msgs });
  }
  const payload = {
    exportedAt: new Date().toISOString(),
    user: { name: user.name, email: user.email, createdAt: user.createdAt },
    settings: {
      theme: settings.theme,
      provider: settings.provider,
      model: settings.model,
      personality: settings.personality,
      memoryEnabled: settings.memoryEnabled,
    },
    conversations: result,
  };
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="nova-ai-datos.json"',
      "Cache-Control": "no-store",
    },
  });
});
