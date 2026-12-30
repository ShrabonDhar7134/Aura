import { useLayoutEffect, useRef, useState } from 'react';
import css from './Headline.module.css';

/**
 * Living type. Heat adds weight and wind adds width, through --wght and --wdth.
 * Line breaks are measured once at the widest setting, so the letters can change shape
 * without a single word jumping to another line.
 */
export function Headline({ text: raw, as: Tag = 'h1', size = 'big', lines: reserve = 3, focusId }: { text: string; as?: 'h1' | 'h2' | 'p'; size?: 'big' | 'mid'; lines?: number; focusId?: string }) {
  // "1 PM" never splits across lines.
  const text = raw.replace(/(\d) ([AP]M)/g, '$1\u00a0$2').replace(/US AQI (\d)/, 'US\u00a0AQI\u00a0$1');
  const ghost = useRef<HTMLSpanElement>(null);
  const [lines, setLines] = useState<string[]>([text]);

  useLayoutEffect(() => {
    const el = ghost.current;
    if (!el) return;
    const measure = () => {
      const out: string[][] = [];
      let y = -99;
      for (const w of el.children) {
        const top = (w as HTMLElement).offsetTop;
        if (Math.abs(top - y) > 4) { out.push([]); y = top; }
        out.at(-1)!.push(w.textContent ?? '');
      }
      setLines((old) => { const next = out.map((l) => l.join(' ')); return next.join('|') === old.join('|') ? old : next; });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [text]);

  let n = 0;
  return (
    <Tag className={`${css.headline} ${css[size]}`} style={{ '--lines': reserve } as React.CSSProperties} tabIndex={-1} {...(focusId && { id: focusId })}>
      <span className="sr">{text}</span>
      <span ref={ghost} className={css.ghost} aria-hidden="true">{text.split(' ').map((w, i) => <span key={i}>{w}</span>)}</span>
      <span className={css.live} aria-hidden="true" key={text}>
        {lines.map((l, i) => (
          <span key={i} className={css.line}>
            <span className={css.rise} style={{ '--i': i } as React.CSSProperties}>
              {[...l].map((ch, j) => <span key={j} className={css.ch} style={{ '--n': n++ } as React.CSSProperties}>{ch === ' ' ? '\u00a0' : ch}</span>)}
            </span>
          </span>
        ))}
      </span>
    </Tag>
  );
}
