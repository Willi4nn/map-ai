import type { Quota } from "@/data/quota";

export type GenerationState =
  | "idle"
  | "loading"
  | "quota"
  | "limit"
  | "refused"
  | "error";

/** Lê uma resposta que chega aos poucos, uma linha de JSON por vez. */
export async function* readLines<Event>(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<Event> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) if (line) yield JSON.parse(line);
  }
}

/** A resposta 429 diz qual limite acabou e quando ele volta. */
export const readQuota = async (res: Response): Promise<Quota> =>
  (await res.json()).quota;
