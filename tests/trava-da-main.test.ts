import { expect, test } from "vitest";

// Falha de propósito, para provar que a main recusa PR com teste quebrado. Não juntar.
test("a main recusa um PR com teste quebrado", () => {
  expect("quebrado").toBe("inteiro");
});
