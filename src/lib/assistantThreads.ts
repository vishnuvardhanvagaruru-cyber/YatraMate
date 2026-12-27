export interface StoredAssistantTurn {
  id: string;
  prompt: string;
  answer: string;
}

export interface StoredAssistantThread {
  id: string;
  title: string;
  updatedAt: number;
  turns: StoredAssistantTurn[];
}

const STORAGE_PREFIX = "yatramate_v2_ai_chats_";
const MAX_THREADS = 20;
const MAX_TURNS = 30;

export function assistantThreadsKey(userId?: string): string {
  return STORAGE_PREFIX + (userId ?? "guest");
}

export function loadAssistantThreads(key: string): StoredAssistantThread[] {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_THREADS).flatMap((item): StoredAssistantThread[] => {
      if (!item || typeof item.id !== "string" || !Array.isArray(item.turns)) return [];
      const turns: StoredAssistantTurn[] = item.turns.slice(0, MAX_TURNS).flatMap(
        (turn: StoredAssistantTurn) =>
          turn && typeof turn.id === "string" &&
          typeof turn.prompt === "string" && typeof turn.answer === "string"
            ? [{
                id: turn.id,
                prompt: turn.prompt.slice(0, 1800),
                answer: turn.answer.slice(0, 12000),
              }]
            : []
      );
      if (!turns.length) return [];
      return [{
        id: item.id,
        title: typeof item.title === "string" ? item.title.slice(0, 80) : "Chat",
        updatedAt: typeof item.updatedAt === "number" ? item.updatedAt : 0,
        turns,
      }];
    });
  } catch {
    return [];
  }
}

export function saveAssistantThreads(key: string, threads: StoredAssistantThread[]): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(threads.slice(0, MAX_THREADS).map((thread) => ({
      ...thread,
      turns: thread.turns.slice(-MAX_TURNS),
    }))));
    return true;
  } catch {
    return false;
  }
}

export async function readAssistantStream(
  response: Response,
  onDelta: (text: string) => void
): Promise<void> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("The AI response was empty.");
  const decoder = new TextDecoder();
  let pending = "";
  let finished = false;
  const consume = (line: string) => {
    if (!line.trim()) return;
    const event = JSON.parse(line) as { type: string; text?: string; message?: string };
    if (event.type === "delta" && typeof event.text === "string") onDelta(event.text);
    if (event.type === "done") finished = true;
    if (event.type === "error") throw new Error(event.message ?? "The AI response was interrupted.");
  };
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      pending += decoder.decode(chunk.value, { stream: true });
      let newline = pending.indexOf("\n");
      while (newline >= 0) {
        consume(pending.slice(0, newline));
        pending = pending.slice(newline + 1);
        newline = pending.indexOf("\n");
      }
    }
    pending += decoder.decode();
    if (pending.trim()) consume(pending);
    if (!finished) throw new Error("The AI response was interrupted. Please try again.");
  } finally {
    void reader.cancel().catch(() => {});
  }
}
