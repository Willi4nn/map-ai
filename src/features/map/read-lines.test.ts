import { expect, it } from "vitest";
import { readLines } from "./read-lines";

const body = (bytes: Uint8Array, size: number) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += size)
        controller.enqueue(bytes.slice(i, i + size));
      controller.close();
    },
  });

it.each([1, 3, 7, 1000])("junta linhas partidas em %i bytes", async (size) => {
  const events = [{ text: "ação 🌱" }, { text: "a\nb" }, { type: "done" }];
  const text = events.map((e) => `${JSON.stringify(e)}\n`).join("\n");
  const read = [];
  for await (const event of readLines(
    body(new TextEncoder().encode(text), size),
  ))
    read.push(event);
  expect(read).toEqual(events);
});

it("linha que não terminou não vira evento", async () => {
  const bytes = new TextEncoder().encode('{"a":1}\n{"b":');
  const read = [];
  for await (const event of readLines(body(bytes, 4))) read.push(event);
  expect(read).toEqual([{ a: 1 }]);
});
