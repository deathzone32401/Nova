import "server-only";
import { ZodError } from "zod";
import { getCurrentUser } from "@/lib/auth";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public headers?: Record<string, string>,
  ) {
    super(message);
  }
}

export function json(data: unknown, status = 200, headers?: Record<string, string>) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

/** Envuelve un handler para convertir errores en respuestas JSON coherentes. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) {
        return json({ error: e.message, code: e.code }, e.status, e.headers);
      }
      if (e instanceof ZodError) {
        const issue = e.issues[0];
        return json({ error: issue?.message ?? "Datos no válidos.", code: "VALIDATION" }, 400);
      }
      console.error("[api] error inesperado:", e instanceof Error ? e.message : "desconocido");
      return json({ error: "Error interno del servidor.", code: "INTERNAL" }, 500);
    }
  };
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "Sesión no válida. Inicia sesión de nuevo.", "UNAUTHORIZED");
  return user;
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "El cuerpo de la petición no es JSON válido.", "BAD_JSON");
  }
}
