type ExportNode = {
  id: string;
  parentId: string | null;
  title: string;
  summary: string;
  position: number;
};

/** Título e resumo são texto puro: nada neles pode virar Markdown ou HTML. */
const plain = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\\`*_[\]<>#|~]/g, "\\$&");

/** A aula entra sem títulos próprios, que quebrariam a hierarquia do mapa. */
function lessonText(markdown: string) {
  let fence = "";
  return markdown
    .trim()
    .split("\n")
    .map((line) => {
      const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1] ?? "";
      if (fence) {
        if (mark.startsWith(fence)) fence = "";
        return line;
      }
      if (mark) {
        fence = mark;
        return line;
      }
      const heading = /^\s{0,3}#{1,6}\s+(.+?)\s*#*$/.exec(line);
      const text = heading ? `**${heading[1].replaceAll("**", "")}**` : line;
      // Fora de código, imagem vira link e HTML vira texto.
      return text
        .split(/(`[^`]*`)/)
        .map((part) =>
          part.startsWith("`")
            ? part
            : part.replaceAll("![", "[").replace(/<(?=[a-z/!?])/gi, "\\<"),
        )
        .join("");
    })
    .join("\n");
}

/**
 * O mapa em Markdown. O número (1.2.3) repete a hierarquia porque o Markdown
 * só tem 6 níveis de título, e o mapa vai até 12.
 */
export function exportMap(
  nodes: ExportNode[],
  lessons: ReadonlyMap<string, string>,
): string {
  const childrenOf = Map.groupBy(
    nodes.toSorted((a, b) => a.position - b.position),
    (n) => n.parentId,
  );
  const parts: string[] = [];
  const write = (node: ExportNode, numbers: number[]) => {
    const hashes = "#".repeat(Math.min(numbers.length + 1, 6));
    const number = numbers.length > 0 ? `${numbers.join(".")}. ` : "";
    parts.push(`${hashes} ${number}${plain(node.title)}`);
    if (node.summary) parts.push(plain(node.summary));
    const lesson = lessons.get(node.id);
    if (lesson) parts.push(lessonText(lesson));
    for (const [i, child] of (childrenOf.get(node.id) ?? []).entries())
      write(child, [...numbers, i + 1]);
  };
  for (const root of childrenOf.get(null) ?? []) write(root, []);
  if (lessons.size > 0)
    parts.push("---", "_A IA pode errar. Confira o que for importante._");
  return `${parts.join("\n\n")}\n`;
}
