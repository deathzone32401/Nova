import { z } from "zod";
import { and, asc, desc, eq, gt, gte, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { HttpError, handler, readJson, requireUser } from "@/lib/api";
import { GroqError, generateTitle, streamGroqChat } from "@/lib/groq";
import { DEFAULT_PERSONALITY } from "@/lib/personality";
import { rateLimit } from "@/lib/rate-limit";
import { getOrCreateSettings, resolveApiKey } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_MESSAGE = 8000;
const MAX_CONTEXT_CHARS = 60_000;
const PER_MINUTE = Number(process.env.NOVA_RATE_LIMIT_PER_MINUTE) || 20;
const PER_DAY = Number(process.env.NOVA_DAILY_LIMIT) || 500;

const bodySchema = z.object({
  conversationId: z.uuid().nullish(),
  message: z.string().max(MAX_MESSAGE, `El mensaje es demasiado largo (máx. ${MAX_MESSAGE} caracteres).`).optional(),
  regenerate: z.boolean().optional(),
  editMessageId: z.uuid().optional(),
});

const titleFrom = (text: string) => {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > 60 ? `${t.slice(0, 57)}…` : t || "Nueva conversación";
};

export const POST = handler(async (req: Request) => {
  const user = await requireUser();

  const rl = rateLimit(`chat:${user.id}`, PER_MINUTE, 60_000);
  if (!rl.ok) {
    throw new HttpError(429, `Vas demasiado rápido. Espera ${rl.retryAfter} s antes de enviar otro mensaje.`, "RATE_LIMIT", {
      "Retry-After": String(rl.retryAfter),
    });
  }

  const body = bodySchema.parse(await readJson(req));
  const text = body.message?.trim() ?? "";

  const settings = await getOrCreateSettings(user.id);
  const resolved = await resolveApiKey(settings);
  if (!resolved) {
    throw new HttpError(400, "Aún no hay una API KEY de Groq configurada. Añádela en Ajustes → API KEY.", "NO_API_KEY");
  }

  // Límite diario de respuestas generadas por usuario.
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(messages)
    .innerJoin(conversations, eq(conversations.id, messages.conversationId))
    .where(
      and(
        eq(conversations.userId, user.id),
        eq(messages.role, "assistant"),
        gte(messages.createdAt, new Date(Date.now() - 86_400_000)),
      ),
    );
  if (count >= PER_DAY) {
    throw new HttpError(429, `Has alcanzado el límite diario de ${PER_DAY} respuestas. Vuelve mañana.`, "DAILY_LIMIT");
  }

  // Conversación (siempre propiedad del usuario).
  let conv: typeof conversations.$inferSelect | undefined;
  let isNew = false;
  if (body.conversationId) {
    [conv] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, body.conversationId), eq(conversations.userId, user.id)))
      .limit(1);
    if (!conv) throw new HttpError(404, "Conversación no encontrada.", "NOT_FOUND");
  } else {
    if (!text || body.regenerate || body.editMessageId) throw new HttpError(400, "Escribe un mensaje.", "EMPTY");
    [conv] = await db.insert(conversations).values({ userId: user.id, title: titleFrom(text) }).returning();
    isNew = true;
  }
  const conversationId = conv.id;

  let userMessageId: string;
  if (body.regenerate) {
    const [lastUser] = await db
      .select()
      .from(messages)
      .where(and(eq(messages.conversationId, conversationId), eq(messages.role, "user")))
      .orderBy(desc(messages.seq))
      .limit(1);
    if (!lastUser) throw new HttpError(400, "No hay ningún mensaje que regenerar.", "EMPTY");
    await db.delete(messages).where(and(eq(messages.conversationId, conversationId), gt(messages.seq, lastUser.seq)));
    userMessageId = lastUser.id;
  } else if (body.editMessageId) {
    if (!text) throw new HttpError(400, "El mensaje no puede estar vacío.", "EMPTY");
    const [target] = await db
      .select()
      .from(messages)
      .where(
        and(eq(messages.id, body.editMessageId), eq(messages.conversationId, conversationId), eq(messages.role, "user")),
      )
      .limit(1);
    if (!target) throw new HttpError(404, "Mensaje no encontrado.", "NOT_FOUND");
    const [earlier] = await db
      .select({ id: messages.id })
      .from(messages)
      .where(and(eq(messages.conversationId, conversationId), lt(messages.seq, target.seq)))
      .limit(1);
    await db.delete(messages).where(and(eq(messages.conversationId, conversationId), gt(messages.seq, target.seq - 1)));
    const [created] = await db
      .insert(messages)
      .values({ conversationId, role: "user", content: text })
      .returning({ id: messages.id });
    userMessageId = created.id;
    if (!earlier) {
      isNew = true; // se editó el primer mensaje: se vuelve a titular
      await db.update(conversations).set({ title: titleFrom(text) }).where(eq(conversations.id, conversationId));
    }
  } else {
    if (!text) throw new HttpError(400, "Escribe un mensaje.", "EMPTY");
    const [created] = await db
      .insert(messages)
      .values({ conversationId, role: "user", content: text })
      .returning({ id: messages.id });
    userMessageId = created.id;
  }
  await db.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, conversationId));

  // Contexto: con la memoria activada se envía el historial de ESTA conversación (recortado); si no, solo el último mensaje.
  const history = await db
    .select({ role: messages.role, content: messages.content })
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(asc(messages.seq));
  let context = history.slice(-1);
  if (settings.memoryEnabled) {
    context = [];
    let chars = 0;
    for (let i = history.length - 1; i >= 0; i--) {
      chars += history[i].content.length;
      if (chars > MAX_CONTEXT_CHARS && context.length > 0) break;
      context.unshift(history[i]);
    }
  }

  const personality = settings.personality.trim() || DEFAULT_PERSONALITY;
  const system = `${personality}\n\nFecha y hora actuales: ${new Date().toLocaleString("es-ES", { dateStyle: "full", timeStyle: "short", timeZone: "UTC" })} (UTC).`;
  const groqMessages = [
    { role: "system" as const, content: system },
    ...context.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
  ];

  const model = settings.model;
  const apiKey = resolved.key;
  const upstream = new AbortController();
  const signal = AbortSignal.any([req.signal, upstream.signal]);
  const encoder = new TextEncoder();
  const firstUserText = history.find((m) => m.role === "user")?.content ?? text;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (obj: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
        } catch {
          closed = true;
        }
      };

      send({ type: "meta", conversationId, userMessageId, model });

      let full = "";
      let failure: { message: string; code: string } | null = null;
      try {
        for await (const delta of streamGroqChat({ apiKey, model, messages: groqMessages, signal })) {
          full += delta;
          send({ type: "delta", text: delta });
        }
      } catch (e) {
        if (!signal.aborted) {
          if (e instanceof GroqError) {
            failure = { message: e.message, code: e.code };
            console.error(`[chat] Groq respondió con error ${e.status} (${e.code})`);
          } else {
            failure = { message: "Error inesperado al generar la respuesta.", code: "INTERNAL" };
            console.error("[chat] error inesperado:", e instanceof Error ? e.name : "desconocido");
          }
        }
      }

      // Se guarda la respuesta (también si fue parcial por una parada o un error a mitad).
      let assistantId: string | null = null;
      if (full.trim()) {
        try {
          const [saved] = await db
            .insert(messages)
            .values({ conversationId, role: "assistant", content: full, model })
            .returning({ id: messages.id });
          assistantId = saved.id;
          await db.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, conversationId));
        } catch {
          console.error("[chat] no se pudo guardar la respuesta");
        }
      }

      if (failure) send({ type: "error", ...failure, messageId: assistantId });
      else send({ type: "done", messageId: assistantId });

      if (isNew && !failure && full.trim() && !signal.aborted) {
        const title = await generateTitle(apiKey, firstUserText, full);
        if (title) {
          await db.update(conversations).set({ title }).where(eq(conversations.id, conversationId));
          send({ type: "title", title });
        }
      }

      if (!closed) {
        closed = true;
        try {
          controller.close();
        } catch {
          /* ya cerrado */
        }
      }
    },
    cancel() {
      upstream.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
});
