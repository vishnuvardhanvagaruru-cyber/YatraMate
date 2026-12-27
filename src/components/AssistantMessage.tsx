import type { ReactNode } from "react";

function inlineText(text: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={index} className="font-semibold text-stone-950">{part.slice(2, -2)}</strong>;
    }
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (link) {
      return <a key={index} href={link[2]} target="_blank" rel="noopener noreferrer" className="font-medium text-teal-700 underline">{link[1]}</a>;
    }
    return part;
  });
}

// Render the common formatting used in model replies as React elements.
// Raw HTML is always displayed as text.
export function AssistantMessage({ text }: { text: string }) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  const fence = String.fromCharCode(96).repeat(3);
  const bullet = /^\s*[-*+]\s+/;
  const numbered = /^\s*\d+[.)]\s+/;
  const heading = /^\s*#{1,6}\s+/;
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index++;
      continue;
    }
    if (line.trimStart().startsWith(fence)) {
      const start = index++;
      const code: string[] = [];
      while (index < lines.length && !lines[index].trimStart().startsWith(fence)) {
        code.push(lines[index++]);
      }
      if (index < lines.length) index++;
      blocks.push(<pre key={start} className="overflow-x-auto rounded-xl bg-stone-900 p-3 text-xs text-stone-100"><code>{code.join("\n")}</code></pre>);
      continue;
    }
    if (heading.test(line)) {
      blocks.push(<h3 key={index} className="text-sm font-bold text-stone-950">{inlineText(line.replace(heading, ""))}</h3>);
      index++;
      continue;
    }
    const listPattern = bullet.test(line) ? bullet : numbered.test(line) ? numbered : null;
    if (listPattern) {
      const start = index;
      const items: ReactNode[] = [];
      const startNumber = numbered.test(line) ? Number.parseInt(line.trim(), 10) : undefined;
      while (index < lines.length && listPattern.test(lines[index])) {
        items.push(<li key={index}>{inlineText(lines[index].replace(listPattern, ""))}</li>);
        index++;
      }
      blocks.push(listPattern === bullet
        ? <ul key={start} className="list-disc space-y-1 pl-5">{items}</ul>
        : <ol key={start} start={startNumber} className="list-decimal space-y-1 pl-5">{items}</ol>);
      continue;
    }
    const start = index;
    const paragraph = [line];
    index++;
    while (index < lines.length && lines[index].trim() &&
      !lines[index].trimStart().startsWith(fence) && !heading.test(lines[index]) &&
      !bullet.test(lines[index]) && !numbered.test(lines[index])) {
      paragraph.push(lines[index++]);
    }
    blocks.push(<p key={start} className="whitespace-pre-wrap">{inlineText(paragraph.join("\n"))}</p>);
  }
  return <div className="space-y-2 text-sm leading-relaxed text-stone-900">{blocks}</div>;
}
