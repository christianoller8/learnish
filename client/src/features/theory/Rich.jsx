import { parseRich } from './richText.js';

/**
 * Renders `**bold**` and `*italic*` as React nodes (no HTML parsing). `lang` marks exam English.
 * @param {{ text: string, as?: any, className?: string, lang?: string }} props
 */
export function Rich({ text, as, className, lang }) {
  const Tag = as ?? 'span';
  return (
    <Tag className={className} lang={lang}>
      {parseRich(text).map((token, i) => {
        if (token.type === 'strong') return <strong key={i}>{token.value}</strong>;
        if (token.type === 'em') return <em key={i}>{token.value}</em>;
        return token.value;
      })}
    </Tag>
  );
}
