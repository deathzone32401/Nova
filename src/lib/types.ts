export type UserDTO = { id: string; name: string; email: string };

export type ConversationDTO = {
  id: string;
  title: string;
  pinned: boolean;
  updatedAt: string;
};

export type MessageDTO = {
  id: string;
  role: "user" | "assistant";
  content: string;
  model?: string | null;
  createdAt?: string;
  error?: { message: string; code?: string } | null;
};

export type SettingsDTO = {
  theme: "dark" | "light";
  provider: "groq";
  model: string;
  personality: string;
  memoryEnabled: boolean;
  hasKey: boolean;
  keyMask: string | null;
  keySource: "user" | "env" | "none";
  envKeyAvailable: boolean;
  connectionStatus: "unknown" | "connected" | "error";
  connectionCheckedAt: string | null;
};
