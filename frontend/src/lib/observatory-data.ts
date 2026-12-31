export type TraceStatus = "success" | "failed";

export interface TraceRecord {
  id: string;
  task: string;
  model: string;
  provider: string;
  status: TraceStatus;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  cost: number | null;
  createdAt: string;
  prompt: string;
  output: string;
  error?: string;
  score?: number;
}

export interface ModelOption {
  id: string;
  name: string;
  provider: string;
  family: string;
}

export const modelOptions: ModelOption[] = [
  {
    id: "anthropic/claude-sonnet-4",
    name: "Claude Sonnet 4",
    provider: "Anthropic",
    family: "Claude",
  },
  { id: "openai/gpt-4.1", name: "GPT-4.1", provider: "OpenAI", family: "GPT" },
  { id: "google/gemini-2.5-pro", name: "Gemini 2.5 Pro", provider: "Google", family: "Gemini" },
  {
    id: "openrouter/llama-3.3-70b",
    name: "Llama 3.3 70B",
    provider: "OpenRouter",
    family: "Llama",
  },
];

export const DEFAULT_FALLBACK_ORDER = modelOptions.map((model) => model.id);
export const FALLBACK_STORAGE_KEY = "llm-observatory:fallback-order:v1";

export const demoTraces: TraceRecord[] = [
  {
    id: "trc_8f31c2",
    task: "Summarize quarterly report",
    model: "Claude Sonnet 4",
    provider: "Anthropic",
    status: "success",
    latencyMs: 684,
    inputTokens: 1842,
    outputTokens: 326,
    cost: 0.0184,
    createdAt: "Today, 10:42 AM",
    prompt:
      "Summarize the attached quarterly results into three concise bullets, highlighting revenue growth, margin movement, and the main operational risk.",
    output:
      "• Revenue grew 18% year over year, led by the enterprise segment.\n• Gross margin improved 2.4 points as infrastructure costs normalized.\n• The main watch item is slower expansion in the European region.",
    score: 94,
  },
  {
    id: "trc_8f31b9",
    task: "Classify support ticket",
    model: "GPT-4.1",
    provider: "OpenAI",
    status: "success",
    latencyMs: 912,
    inputTokens: 412,
    outputTokens: 48,
    cost: 0.0048,
    createdAt: "Today, 10:39 AM",
    prompt:
      "Assign this support request a category and urgency: 'I was charged twice for my annual plan and need a refund before the renewal date.'",
    output: "Category: Billing · Urgency: High · Suggested route: Payments support",
    score: 97,
  },
  {
    id: "trc_8f31a5",
    task: "Extract invoice fields",
    model: "Gemini 2.5 Pro",
    provider: "Google",
    status: "failed",
    latencyMs: 10000,
    inputTokens: 0,
    outputTokens: 0,
    cost: null,
    createdAt: "Today, 10:31 AM",
    prompt:
      "Extract the invoice number, issue date, due date, and total amount from the supplied document as JSON.",
    output: "",
    error: "Request timed out after 10 seconds. No response was recorded.",
  },
  {
    id: "trc_8f3198",
    task: "Draft product description",
    model: "Claude Sonnet 4",
    provider: "Anthropic",
    status: "success",
    latencyMs: 741,
    inputTokens: 826,
    outputTokens: 211,
    cost: 0.0097,
    createdAt: "Today, 10:27 AM",
    prompt:
      "Write a warm, clear product description for a compact insulated travel mug. Mention its recycled steel body and leak-resistant lid without making unsupported claims.",
    output:
      "A reliable everyday companion, made to go wherever the day takes you. This compact travel mug pairs a recycled steel body with a thoughtfully designed, leak-resistant lid—easy to carry, easy to clean, and ready for your next coffee run.",
    score: 91,
  },
  {
    id: "trc_8f317f",
    task: "Answer policy question",
    model: "GPT-4.1",
    provider: "OpenAI",
    status: "success",
    latencyMs: 538,
    inputTokens: 1240,
    outputTokens: 192,
    cost: 0.0071,
    createdAt: "Today, 10:18 AM",
    prompt:
      "Based on the supplied policy, can a customer cancel a monthly plan and keep access until the billing period ends? Cite the relevant section.",
    output:
      "Yes. Customers who cancel a monthly plan keep access through the end of their current billing period (Section 4.2). The cancellation stops the next renewal; it does not end access immediately.",
    score: 96,
  },
  {
    id: "trc_8f3151",
    task: "Generate SQL explanation",
    model: "Llama 3.3 70B",
    provider: "OpenRouter",
    status: "success",
    latencyMs: 1264,
    inputTokens: 638,
    outputTokens: 274,
    cost: 0.0026,
    createdAt: "Today, 10:06 AM",
    prompt:
      "Explain what this SQL query returns in plain English, and call out any assumptions about null values.",
    output:
      "This query returns one row per active account, along with its latest invoice total. Accounts without a matching invoice may still appear if the join is left-sided; the result depends on how null totals are handled downstream.",
    score: 88,
  },
  {
    id: "trc_8f3129",
    task: "Rewrite onboarding email",
    model: "Gemini 2.5 Pro",
    provider: "Google",
    status: "success",
    latencyMs: 803,
    inputTokens: 517,
    outputTokens: 238,
    cost: 0.0059,
    createdAt: "Yesterday, 4:48 PM",
    prompt:
      "Make this onboarding email friendlier and more concise. Keep the setup instructions and don't add features that aren't mentioned.",
    output:
      "Welcome aboard! Start by confirming your workspace details, then invite your team from Settings. You can finish setup whenever you're ready—your saved progress will be here when you return.",
    score: 92,
  },
  {
    id: "trc_8f30fc",
    task: "Detect PII in message",
    model: "Claude Sonnet 4",
    provider: "Anthropic",
    status: "success",
    latencyMs: 476,
    inputTokens: 298,
    outputTokens: 34,
    cost: 0.0031,
    createdAt: "Yesterday, 4:34 PM",
    prompt:
      "Identify whether the message contains personally identifying information and return the type, if present.",
    output: "PII detected: email address. Type: contact information.",
    score: 99,
  },
];

export const requestTrend = [
  { day: "May 08", requests: 820, successful: 798 },
  { day: "May 09", requests: 910, successful: 884 },
  { day: "May 10", requests: 760, successful: 746 },
  { day: "May 11", requests: 1080, successful: 1048 },
  { day: "May 12", requests: 1240, successful: 1215 },
  { day: "May 13", requests: 1120, successful: 1096 },
  { day: "May 14", requests: 1390, successful: 1364 },
  { day: "May 15", requests: 1280, successful: 1253 },
  { day: "May 16", requests: 1520, successful: 1494 },
  { day: "May 17", requests: 1320, successful: 1294 },
  { day: "May 18", requests: 1680, successful: 1648 },
  { day: "May 19", requests: 1490, successful: 1466 },
  { day: "May 20", requests: 1820, successful: 1798 },
  { day: "May 21", requests: 1940, successful: 1915 },
];

export const modelSpend = [
  { model: "Claude Sonnet 4", spend: 18.42, calls: 9520 },
  { model: "GPT-4.1", spend: 11.86, calls: 8640 },
  { model: "Gemini 2.5 Pro", spend: 5.94, calls: 4370 },
  { model: "Llama 3.3 70B", spend: 2.2, calls: 2361 },
];

export const sampleComparisons: Record<
  string,
  { output: string; latencyMs: number; tokens: number; cost: number; score: number }
> = {
  "anthropic/claude-sonnet-4": {
    output:
      "A circuit breaker protects a system from repeated calls to a failing service. After a run of failures, it temporarily stops sending requests, gives the service time to recover, then allows a small number of test requests before fully reopening.",
    latencyMs: 684,
    tokens: 78,
    cost: 0.0042,
    score: 94,
  },
  "openai/gpt-4.1": {
    output:
      "A circuit breaker is a reliability pattern for unstable services. It pauses requests after repeated errors, preventing a small outage from cascading. Once a cooldown passes, it tests the service with a limited request and resumes normal traffic if that succeeds.",
    latencyMs: 912,
    tokens: 75,
    cost: 0.0037,
    score: 91,
  },
  "google/gemini-2.5-pro": {
    output:
      "Think of a circuit breaker like the one in a home: when a service keeps failing, the system trips the breaker and stops calling it for a short time. This reduces pressure on the failing service. Later, a test request checks whether it is healthy again.",
    latencyMs: 538,
    tokens: 73,
    cost: 0.0028,
    score: 89,
  },
  "openrouter/llama-3.3-70b": {
    output:
      "A circuit breaker watches calls to another service. If too many fail, it switches to an open state and rejects or redirects new calls for a cooldown period. It then tries a limited request; success closes the breaker, while failure starts another cooldown.",
    latencyMs: 1264,
    tokens: 72,
    cost: 0.0014,
    score: 87,
  },
};

export function parseFallbackOrder(raw: string | null): string[] {
  if (!raw) return [...DEFAULT_FALLBACK_ORDER];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_FALLBACK_ORDER];
    const known = parsed.filter(
      (value: unknown): value is string =>
        typeof value === "string" && DEFAULT_FALLBACK_ORDER.includes(value),
    );
    const unique = [...new Set(known)];
    return [...unique, ...DEFAULT_FALLBACK_ORDER.filter((id) => !unique.includes(id))];
  } catch {
    return [...DEFAULT_FALLBACK_ORDER];
  }
}

export function readFallbackOrder(): string[] {
  if (typeof window === "undefined") return [...DEFAULT_FALLBACK_ORDER];
  try {
    return parseFallbackOrder(window.localStorage.getItem(FALLBACK_STORAGE_KEY));
  } catch {
    return [...DEFAULT_FALLBACK_ORDER];
  }
}

export function saveFallbackOrder(order: string[]): void {
  if (typeof window === "undefined") return;
  const normalized = parseFallbackOrder(JSON.stringify(order));
  try {
    window.localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Keep the screen usable when browser storage is unavailable or full.
  }
}

export function moveFallbackItem(order: string[], modelId: string, direction: -1 | 1): string[] {
  const currentIndex = order.indexOf(modelId);
  const nextIndex = currentIndex + direction;
  if (currentIndex < 0 || nextIndex < 0 || nextIndex >= order.length) return order;
  const reordered = [...order];
  const current = reordered[currentIndex];
  const next = reordered[nextIndex];
  if (current === undefined || next === undefined) return order;
  reordered[currentIndex] = next;
  reordered[nextIndex] = current;
  return reordered;
}
