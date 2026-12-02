import { Fragment, type ReactNode } from "react";

// Minimal, dependency-free markdown for PAMPA IA replies: paragraphs, "-"/"*"
// bullets, numbered lists, **bold** and `code`. Builds React elements only —
// never injects HTML — so model output cannot smuggle markup into the page.

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const token = match[0];
    if (token.startsWith("**")) {
      parts.push(
        <strong key={`${keyPrefix}-b${index}`} className="font-semibold">
          {token.slice(2, -2)}
        </strong>,
      );
    } else {
      parts.push(
        <code key={`${keyPrefix}-c${index}`} className="rounded bg-muted px-1 py-0.5 text-[0.85em]">
          {token.slice(1, -1)}
        </code>,
      );
    }
    last = match.index + token.length;
    index += 1;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

type Block =
  | { kind: "paragraph"; lines: string[] }
  | { kind: "bullets"; items: string[] }
  | { kind: "numbered"; items: string[] };

function parseBlocks(content: string): Block[] {
  const blocks: Block[] = [];
  for (const rawLine of content.replace(/\r\n/g, "\n").split("\n")) {
    const line = rawLine.trimEnd();
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const current = blocks[blocks.length - 1];
    if (!line.trim()) {
      blocks.push({ kind: "paragraph", lines: [] });
    } else if (bullet) {
      if (current?.kind === "bullets") current.items.push(bullet[1]);
      else blocks.push({ kind: "bullets", items: [bullet[1]] });
    } else if (numbered) {
      if (current?.kind === "numbered") current.items.push(numbered[1]);
      else blocks.push({ kind: "numbered", items: [numbered[1]] });
    } else if (current?.kind === "paragraph") {
      current.lines.push(line.replace(/^#{1,6}\s+/, ""));
    } else {
      blocks.push({ kind: "paragraph", lines: [line.replace(/^#{1,6}\s+/, "")] });
    }
  }
  return blocks.filter((block) =>
    block.kind === "paragraph" ? block.lines.length > 0 : block.items.length > 0,
  );
}

export function SimpleMarkdown({ content }: { content: string }) {
  const blocks = parseBlocks(content);
  return (
    <div className="space-y-2">
      {blocks.map((block, blockIndex) => {
        const key = `blk${blockIndex}`;
        if (block.kind === "bullets" || block.kind === "numbered") {
          const List = block.kind === "bullets" ? "ul" : "ol";
          return (
            <List
              key={key}
              className={
                block.kind === "bullets"
                  ? "list-disc space-y-1 pl-5"
                  : "list-decimal space-y-1 pl-5"
              }
            >
              {block.items.map((item, itemIndex) => (
                <li key={`${key}-${itemIndex}`}>{renderInline(item, `${key}-${itemIndex}`)}</li>
              ))}
            </List>
          );
        }
        return (
          <p key={key}>
            {block.lines.map((line, lineIndex) => (
              <Fragment key={`${key}-${lineIndex}`}>
                {lineIndex > 0 ? <br /> : null}
                {renderInline(line, `${key}-${lineIndex}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
