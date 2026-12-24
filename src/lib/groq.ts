import "server-only";
import { isChatModel } from "@/lib/models";

// Endpoint oficial de Groq. GROQ_API_BASE solo existe para pruebas/proxies compatibles con OpenAI.
const BASE = process.env.GROQ_API_BASE?.replace(/\/+$/, "") || "https://api.groq.com/openai/v1";

export class GroqError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public retryAfter?: number,
  ) {
    super(message);
  }
}

type GroqMessage = { role: "system" | "user" | "assistant"; content: string };

async function toGroqError(res: Response, model?: string): Promise<GroqError> {
  let detail = "";
  try {
    const body = await res.json();
    detail = body?.error?.message ?? "";
  } catch {
    /* sin cuerpo */
  }
  const retry = Number(res.headers.get("retry-after")) || undefined;
  switch (res.status) {
    case 401:
      return new GroqError("La API KEY de Groq no es válida o ha sido revocada.", 401, "INVALID_KEY");
    case 403:
      return new GroqError("Groq ha denegado el acceso (permisos de la clave u organización).", 403, "FORBIDDEN");
    case 404:
      return new GroqError(
        `El modelo «${model ?? "seleccionado"}» no está disponible. Elige otro modelo.`,
        404,
        "MODEL_NOT_FOUND",
      );
    case 413:
      return new GroqError("La conversación es demasiado larga para este modelo. Inicia un chat nuevo.", 413, "TOO_LARGE");
    case 429:
      return new GroqError(
        `Has alcanzado el límite de uso de Groq.${retry ? ` Vuelve a intentarlo en ${retry} s.` : " Inténtalo de nuevo en unos instantes."}`,
        429,
        "GROQ_RATE_LIMIT",
        retry,
      );
    case 400:
      if (/decommission|does not exist|not found/i.test(detail)) {
        return new GroqError(`El modelo «${model ?? ""}» ya no está disponible. Elige otro modelo.`, 400, "MODEL_NOT_FOUND");
      }
      return new GroqError(`Groq rechazó la petición${detail ? `: ${detail}` : "."}`, 400, "BAD_REQUEST");
    default:
      if (res.status >= 500) {
        return new GroqError("Groq no está disponible temporalmente. Inténtalo de nuevo.", res.status, "GROQ_DOWN");
      }
      return new GroqError(`Error inesperado de Groq (${res.status}).`, res.status, "GROQ_ERROR");
  }
}

function networkError(e: unknown): never {
  if (e instanceof GroqError) throw e;
  if (e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError")) throw e;
  throw new GroqError("No se pudo conectar con Groq. Revisa la conexión del servidor.", 503, "NETWORK");
}

/** Lista los modelos de chat disponibles para la clave. También sirve para probar la conexión. */
export async function listGroqModels(apiKey: string): Promise<string[]> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
  } catch (e) {
    networkError(e);
  }
  if (!res.ok) throw await toGroqError(res);
  const data = (await res.json()) as { data?: { id: string; active?: boolean }[] };
  return (data.data ?? [])
    .filter((m) => m.active !== false && isChatModel(m.id))
    .map((m) => m.id)
    .sort();
}

function extraParams(model: string): Record<string, unknown> {
  // Oculta el bloque de razonamiento (<think>) en modelos que lo emiten en el contenido.
  if (/qwen3|deepseek-r1/i.test(model)) return { reasoning_format: "hidden" };
  return {};
}

/** Chat en streaming. Emite fragmentos de texto conforme llegan desde Groq. */
export async function* streamGroqChat(opts: {
  apiKey: string;
  model: string;
  messages: GroqMessage[];
  signal?: AbortSignal;
}): AsyncGenerator<string> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${opts.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: opts.model,
        messages: opts.messages,
        stream: true,
        temperature: 0.7,
        ...extraParams(opts.model),
      }),
      signal: opts.signal,
      cache: "no-store",
    });
  } catch (e) {
    networkError(e);
  }
  if (!res.ok) throw await toGroqError(res, opts.model);
  if (!res.body) throw new GroqError("Groq no devolvió datos.", 502, "EMPTY");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    const parseDataLine = (rawLine: string): string | null => {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) return null;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") return null;
      let chunk: { choices?: { delta?: { content?: string } }[]; error?: { message?: string } };
      try {
        chunk = JSON.parse(payload);
      } catch {
        return null;
      }
      if (chunk.error) {
        throw new GroqError(`Groq interrumpió la respuesta: ${chunk.error.message ?? "error"}`, 502, "STREAM_ERROR");
      }
      return chunk.choices?.[0]?.delta?.content ?? null;
    };

    let finished = false;
    while (!finished) {
      const { done, value } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        finished = true;
      } else {
        buffer += decoder.decode(value, { stream: true });
      }

      let nl: number;
      while ((nl = buffer.indexOf("\\n")) >= 0) {
        const line = buffer.slice(0, nl).replace(/\\r$/, "");
        buffer = buffer.slice(nl + 1);
        if (line.trim() === "data: [DONE]") {
          finished = true;
          break;
        }
        const text = parseDataLine(line);
        if (text) yield text;
      }
    }

    // Procesa también el último evento si el servidor no envía salto de línea final.
    if (buffer.trim() && buffer.trim() !== "data: [DONE]") {
      const text = parseDataLine(buffer);
      if (text) yield text;
    }
  } catch (e) {
    if (e instanceof GroqError) throw e;
    if (e instanceof Error && e.name === "AbortError") throw e;
    throw new GroqError("Se perdió la conexión con Groq durante la respuesta.", 502, "STREAM_BROKEN");
  } finally {
    reader.cancel().catch(() => {});
  }
}

/** Genera un título corto para la conversación. Devuelve null si falla (no es crítico). */
export async function generateTitle(apiKey: string, userText: string, assistantText: string): Promise<string | null> {
  try {
    const res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        temperature: 0.3,
        max_tokens: 24,
        messages: [
          {
            role: "system",
            content:
              "Genera un título de 2 a 6 palabras que resuma la conversación, en el mismo idioma del usuario. Responde SOLO con el título, sin comillas ni punto final.",
          },
          { role: "user", content: `Usuario: ${userText.slice(0, 600)}\n\nAsistente: ${assistantText.slice(0, 600)}` },
        ],
      }),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json();
    const raw: string = data?.choices?.[0]?.message?.content ?? "";
    const title = raw.replace(/["«»“”\n\r]/g, " ").replace(/\s+/g, " ").replace(/[.。]+$/, "").trim();
    return title && title.length <= 80 ? title : null;
  } catch {
    return null;
  }
}
