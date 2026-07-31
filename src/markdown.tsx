import { useState, type ReactNode } from "react";
import { useStore } from "./store";
import { ui } from "./i18n";

/*
 * Minimal, XSS-safe markdown renderer.
 * Everything is emitted as React text nodes/elements — no dangerouslySetInnerHTML.
 * Supports: code fences, headings, blockquotes, ul/ol lists, paragraphs,
 * inline links, **bold**, *italic*, `code`.
 */

function inline(text: string, kp: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\[([^\]]+)\]\((https?:\/\/[^)\s]+)\))|(\*\*([^*]+)\*\*)|(\*([^*\n]+)\*)|(`([^`]+)`)/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[2] != null) out.push(<a key={kp + i} className="md-link" href={m[3]} target="_blank" rel="noreferrer">{m[2]}</a>);
    else if (m[5] != null) out.push(<strong key={kp + i}>{m[5]}</strong>);
    else if (m[7] != null) out.push(<em key={kp + i}>{m[7]}</em>);
    else if (m[9] != null) out.push(<code key={kp + i} className="md-ic">{m[9]}</code>);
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

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const language = useStore((s) => s.language);
  const t = (tr: string, en: string) => ui(language, tr, en);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch { /* clipboard unavailable */ }
  };

  return (
    <div className="md-code">
      <div className="md-code-head">
        <span className="md-lang">{lang || t("kod", "code")}</span>
        <button className="md-copy" onClick={() => void copy()} title={t("Kod bloğunu panoya kopyala", "Copy code block to clipboard")}>
          {copied ? t("kopyalandı", "copied") : t("kopyala", "copy")}
        </button>
      </div>
      <pre><code>{code}</code></pre>
    </div>
  );
}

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
      blocks.push(<CodeBlock key={k++} lang={lang} code={buf.join("\n")} />);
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
