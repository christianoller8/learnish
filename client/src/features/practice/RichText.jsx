import { Fragment } from 'react';

/**
 * Minimal rich text of the content (ARCHITECTURE §5.13): `**bold**` and `*italic*`, no HTML.
 * Italics are usually English examples, so they get `lang="en"` (Literata).
 * @param {string} text
 * @returns {{ kind: 'text'|'strong'|'em', text: string }[]}
 */
export function parseRich(text) {
  const parts = [];
  const pattern = /\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let last = 0;
  let match = pattern.exec(text ?? '');
  while (match) {
    if (match.index > last) parts.push({ kind: 'text', text: text.slice(last, match.index) });
    if (match[1] !== undefined) parts.push({ kind: 'strong', text: match[1] });
    else parts.push({ kind: 'em', text: match[2] });
    last = match.index + match[0].length;
    match = pattern.exec(text);
  }
  if (last < (text ?? '').length) parts.push({ kind: 'text', text: text.slice(last) });
  return parts;
}

/** Renders `**bold**` / `*italic*` as elements. @param {{ children: string }} props */
export function RichText({ children }) {
  return (
    <>
      {parseRich(children).map((part, index) => {
        if (part.kind === 'strong') return <strong key={index}>{part.text}</strong>;
        if (part.kind === 'em')
          return (
            <em key={index} lang="en">
              {part.text}
            </em>
          );
        return <Fragment key={index}>{part.text}</Fragment>;
      })}
    </>
  );
}
