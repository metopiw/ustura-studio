import { type ReactNode } from "react";

/*
 * Minimal, XSS-safe markdown renderer.
 * Everything is emitted as React text nodes/elements — no dangerouslySetInnerHTML.
 * Supports: code fences, headings, blockquotes, ul/ol lists, paragraphs,
 * inline **bold**, *italic*, `code`.
 */

function inline(text: string, kp: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*([^*]+)\*\*)|(\*([^*\n]+)\*)|(`([^`]+)`)/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[2] != null) out.push(<strong key={kp + i}>{m[2]}</strong>);
    else if (m[4] != null) out.push(<em key={kp + i}>{m[4]}</em>);
    else if (m[6] != null) out.push(<code key={kp + i} className="md-ic">{m[6]}</code>);
    last = m.index + m[0].length;
    i++;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const RE_FENCE = /^```/;
const RE_HEAD = /^(#{1,4})\s+(.*)$/;
const RE_QUOTE = /^>\s?/;
const RE_UL = /^\s*[-*•]\s+/;
const RE_OL = /^\s*\d+[.)]\s+/;
const RE_SPECIAL = /^(```|#{1,4}\s|>\s?|\s*[-*•]\s|\s*\d+[.)]\s)/;

export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = (text || "").split("\n");
  let i = 0, k = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (RE_FENCE.test(line)) {
      const lang = line.slice(3).trim();
      const buf: string[] = [];
      i++;
      while (i < lines.length && !RE_FENCE.test(lines[i])) buf.push(lines[i++]);
      i++; // closing fence
      blocks.push(
        <pre key={k++} className="md-code">
          {lang && <span className="md-lang">{lang}</span>}
          <code>{buf.join("\n")}</code>
        </pre>
      );
      continue;
    }

    const h = RE_HEAD.exec(line);
    if (h) {
      const lvl = Math.min(h[1].length, 4);
      blocks.push(<div key={k++} className={"md-h md-h" + lvl}>{inline(h[2], "h" + k)}</div>);
      i++;
      continue;
    }

    if (RE_QUOTE.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && RE_QUOTE.test(lines[i])) buf.push(lines[i++].replace(RE_QUOTE, ""));
      blocks.push(
        <blockquote key={k++} className="md-quote">
          {buf.map((l, j) => <p key={j}>{inline(l, "q" + k + "_" + j)}</p>)}
        </blockquote>
      );
      continue;
    }

    if (RE_UL.test(line)) {
      const items: string[] = [];
      while (i < lines.length && RE_UL.test(lines[i])) items.push(lines[i++].replace(RE_UL, ""));
      blocks.push(<ul key={k++} className="md-list">{items.map((it, j) => <li key={j}>{inline(it, "l" + k + "_" + j)}</li>)}</ul>);
      continue;
    }

    if (RE_OL.test(line)) {
      const items: string[] = [];
      while (i < lines.length && RE_OL.test(lines[i])) items.push(lines[i++].replace(RE_OL, ""));
      blocks.push(<ol key={k++} className="md-list">{items.map((it, j) => <li key={j}>{inline(it, "o" + k + "_" + j)}</li>)}</ol>);
      continue;
    }

    if (!line.trim()) { i++; continue; }

    const buf: string[] = [line];
    i++;
    while (i < lines.length && lines[i].trim() && !RE_SPECIAL.test(lines[i])) buf.push(lines[i++]);
    blocks.push(
      <p key={k++} className="md-p">
        {buf.map((l, j) => (
          <span key={j}>
            {inline(l, "p" + k + "_" + j)}
            {j < buf.length - 1 ? <br /> : null}
          </span>
        ))}
      </p>
    );
  }

  return <div className="md">{blocks}</div>;
}
