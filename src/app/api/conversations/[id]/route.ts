import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { HttpError, handler, json, readJson, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const idSchema = z.uuid("Conversación no válida.");

async function ownConversation(userId: string, rawId: string) {
  const parsed = idSchema.safeParse(rawId);
  if (!parsed.success) throw new HttpError(404, "Conversación no encontrada.", "NOT_FOUND");
  const [conv] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, parsed.data), eq(conversations.userId, userId)))
    .limit(1);
  if (!conv) throw new HttpError(404, "Conversación no encontrada.", "NOT_FOUND");
  return conv;
}

export const GET = handler(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser();
  const conv = await ownConversation(user.id, (await ctx.params).id);
  const rows = await db
    .select({ id: messages.id, role: messages.role, content: messages.content, model: messages.model, createdAt: messages.createdAt })
    .from(messages)
    .where(eq(messages.conversationId, conv.id))
    .orderBy(asc(messages.seq));
  return json({
    conversation: { id: conv.id, title: conv.title, pinned: conv.pinned, updatedAt: conv.updatedAt.toISOString() },
    messages: rows.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
  });
});

const patchSchema = z.object({
  title: z.string().trim().min(1, "El título no puede estar vacío.").max(120, "Título demasiado largo.").optional(),
  pinned: z.boolean().optional(),
});

export const PATCH = handler(async (req: Request, ctx: Ctx) => {
  const user = await requireUser();
  const conv = await ownConversation(user.id, (await ctx.params).id);
  const body = patchSchema.parse(await readJson(req));
  const [row] = await db
    .update(conversations)
    .set({ ...body })
    .where(eq(conversations.id, conv.id))
    .returning();
  return json({ conversation: { id: row.id, title: row.title, pinned: row.pinned, updatedAt: row.updatedAt.toISOString() } });
});

export const DELETE = handler(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser();
  const conv = await ownConversation(user.id, (await ctx.params).id);
  await db.delete(conversations).where(eq(conversations.id, conv.id));
  return json({ ok: true });
});
