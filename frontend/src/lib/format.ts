export function getProviderKey(model: string): string {
  const provider = model.split("/", 1)[0]?.toLowerCase() ?? "other";
  if (provider === "gemini") return "google";
  return provider;
}

export function getProviderLabel(model: string): string {
  const raw = model.split("/", 1)[0]?.toLowerCase() ?? "";
  switch (raw) {
    case "openai":
      return "OpenAI";
    case "anthropic":
      return "Anthropic";
    case "gemini":
      return "Google Gemini";
    case "groq":
      return "Groq";
    case "openrouter":
      return "OpenRouter";
    default:
      return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "Unknown";
  }
}

export function getShortModelName(model: string): string {
  const idx = model.indexOf("/");
  return idx >= 0 ? model.slice(idx + 1) : model;
}

export function formatCost(cost: number | null | undefined, compact = false): string {
  if (cost === null || cost === undefined) return "—";
  if (compact && cost >= 0.01) return `$${cost.toFixed(2)}`;
  if (cost === 0) return "$0.00";
  if (cost < 0.0001) return `$${cost.toFixed(6)}`;
  return `$${cost.toFixed(4)}`;
}

export function formatLatency(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "—";
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  return `${Math.round(ms).toLocaleString()} ms`;
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDayLabel(isoDay: string): string {
  const [year, month, day] = isoDay.split("-").map(Number);
  if (!year || !month || !day) return isoDay;
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function userInitials(email: string): string {
  const local = email.split("@", 1)[0] ?? email;
  const parts = local.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }
  return local.slice(0, 2).toUpperCase() || "U";
}

export function moveItem<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const nextIndex = index + direction;
  if (index < 0 || nextIndex < 0 || nextIndex >= list.length) return list;
  const copy = [...list];
  const a = copy[index];
  const b = copy[nextIndex];
  if (a === undefined || b === undefined) return list;
  copy[index] = b;
  copy[nextIndex] = a;
  return copy;
}
