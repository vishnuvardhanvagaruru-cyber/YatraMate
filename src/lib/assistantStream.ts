// Convert the provider's event stream into the small JSON lines used by the chat UI.
export function createAssistantStream(
  upstream: Response,
  abort: AbortController,
  finish: () => void
): Response {
  const reader = upstream.body?.getReader();
  if (!reader) {
    finish();
    return Response.json(
      { ok: false, reason: "empty_response", message: "The AI response was empty." },
      { status: 502 }
    );
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(output) {
      let pending = "";
      let dataLines: string[] = [];
      let receivedText = false;
      let done = false;
      let finishReason: string | undefined;
      const send = (event: object) => {
        if (!cancelled) output.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      };
      const dispatch = () => {
        if (!dataLines.length) return;
        const data = dataLines.join("\n");
        dataLines = [];
        if (data.trim() === "[DONE]") {
          done = true;
          return;
        }
        let event: unknown;
        try {
          event = JSON.parse(data);
        } catch {
          return;
        }
        if (!event || typeof event !== "object") return;
        const item = event as Record<string, unknown>;
        let text = typeof item.response === "string" ? item.response : "";
        if (Array.isArray(item.choices)) {
          const choice = item.choices[0] as { delta?: { content?: unknown }; finish_reason?: unknown } | undefined;
          if (typeof choice?.finish_reason === "string") finishReason = choice.finish_reason;
          if (typeof choice?.delta?.content === "string") text = choice.delta.content;
        }
        if (text) {
          receivedText = true;
          send({ type: "delta", text });
        }
      };
      const consumeLines = () => {
        let newline = pending.indexOf("\n");
        while (newline >= 0) {
          const line = pending.slice(0, newline).replace(/\r$/, "");
          pending = pending.slice(newline + 1);
          if (!line) dispatch();
          else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
          newline = pending.indexOf("\n");
        }
      };

      try {
        while (!done && !cancelled) {
          const chunk = await reader.read();
          if (chunk.done) break;
          pending += decoder.decode(chunk.value, { stream: true });
          consumeLines();
        }
        if (!cancelled) {
          pending += decoder.decode();
          consumeLines();
          if (pending.startsWith("data:")) dataLines.push(pending.slice(5).trimStart());
          dispatch();
          if (finishReason === "length") {
            send({ type: "error", message: "The AI reached its response limit. Try a shorter question or retry." });
          } else if (!done && !finishReason) {
            send({ type: "error", message: "The AI connection ended before the answer finished. Please retry." });
          } else if (receivedText) {
            send({ type: "done" });
          } else {
            send({ type: "error", message: "The AI returned no visible answer. Please retry." });
          }
          output.close();
        }
      } catch {
        if (!cancelled) {
          send({ type: "error", message: "The AI response was interrupted. Please try again." });
          output.close();
        }
      } finally {
        abort.abort();
        finish();
        void reader.cancel().catch(() => {});
      }
    },
    cancel() {
      cancelled = true;
      abort.abort();
      void reader.cancel().catch(() => {});
      finish();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
