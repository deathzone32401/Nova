import { and, desc, eq, exists, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { handler, json, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const user = await requireUser();
  const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 100);

  const conditions = [eq(conversations.userId, user.id)];
  if (q) {
    const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conditions.push(
      or(
        ilike(conversations.title, pattern),
        exists(
          db
            .select({ one: sql`1` })
            .from(messages)
            .where(and(eq(messages.conversationId, conversations.id), ilike(messages.content, pattern))),
        ),
      )!,
    );
  }

  const rows = await db
    .select({
      id: conversations.id,
      title: conversations.title,
      pinned: conversations.pinned,
      updatedAt: conversations.updatedAt,
    })
    .from(conversations)
    .where(and(...conditions))
    .orderBy(desc(conversations.pinned), desc(conversations.updatedAt))
    .limit(300);

  return json({ conversations: rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() })) });
});

/** Elimina todo el historial del usuario. */
export const DELETE = handler(async () => {
  const user = await requireUser();
  await db.delete(conversations).where(eq(conversations.userId, user.id));
  return json({ ok: true });
});
