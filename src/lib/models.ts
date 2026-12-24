export type ModelInfo = { id: string; label: string; description: string };

export const DEFAULT_MODEL = "llama-3.3-70b-versatile";

/**
 * Registro de modelos. Para añadir o cambiar un modelo basta con editar esta lista:
 * la aplicación también consulta en vivo la lista oficial de Groq con la API KEY del usuario.
 */
export const KNOWN_MODELS: Record<string, { label: string; description: string }> = {
  "llama-3.3-70b-versatile": { label: "Llama 3.3 70B", description: "Versátil y potente. Recomendado." },
  "llama-3.1-8b-instant": { label: "Llama 3.1 8B Instant", description: "Ultrarrápido para tareas ligeras." },
  "openai/gpt-oss-120b": { label: "GPT-OSS 120B", description: "Razonamiento avanzado." },
  "openai/gpt-oss-20b": { label: "GPT-OSS 20B", description: "Razonamiento rápido y eficiente." },
  "meta-llama/llama-4-scout-17b-16e-instruct": { label: "Llama 4 Scout 17B", description: "Moderno y multilingüe." },
  "meta-llama/llama-4-maverick-17b-128e-instruct": { label: "Llama 4 Maverick 17B", description: "Alta calidad, gran contexto." },
  "qwen/qwen3-32b": { label: "Qwen3 32B", description: "Razonamiento y código." },
  "moonshotai/kimi-k2-instruct": { label: "Kimi K2", description: "Excelente en código y agentes." },
  "moonshotai/kimi-k2-instruct-0905": { label: "Kimi K2 (0905)", description: "Excelente en código y agentes." },
};

export const FALLBACK_MODELS: ModelInfo[] = [
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "qwen/qwen3-32b",
].map(toModelInfo);

// Modelos de Groq que no son de chat (audio, moderación, etc.).
const NON_CHAT = /whisper|tts|playai|orpheus|guard|embed|safeguard|compound/i;

export function isChatModel(id: string) {
  return !NON_CHAT.test(id);
}

export function toModelInfo(id: string): ModelInfo {
  const known = KNOWN_MODELS[id];
  if (known) return { id, ...known };
  const short = id.includes("/") ? id.split("/").slice(1).join("/") : id;
  return { id, label: short, description: "Modelo disponible en Groq." };
}
