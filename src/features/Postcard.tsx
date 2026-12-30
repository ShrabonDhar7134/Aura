import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { isSim } from '../data/sim';
import { epochAt } from '../engine';
import { useAdvice } from '../store/hooks';
import { useStore } from '../store/store';
import { CARD, drawCard } from './postcard';
import { download } from './planIt';
import css from './Keepsakes.module.css';

export function dateOf(w: { dayStart: number; utcOffsetSec: number }, h: number): string {
  return new Date(epochAt({ ...w, city: undefined as never }, h) + w.utcOffsetSec * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function Postcard() {
  const { weather, hour, profile, sens, sim } = useStore();
  const advice = useAdvice();
  const cv = useRef<HTMLCanvasElement>(null);
  const [seed, setSeed] = useState(1);
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!weather || !advice) return;
    let ok = true;
    const go = () => { if (ok && cv.current) drawCard(cv.current, { w: weather, hour, headline: advice.text, profile, sens, date: dateOf(weather, hour), sim: isSim(sim), seed }); };
    go();
    void document.fonts.load("600 104px 'Anybody Variable'").then(go);
    return () => { ok = false; };
  }, [weather, advice, hour, profile, sens, sim, seed]);
  if (!weather || !advice) return null;
  const blob = () => new Promise<Blob>((ok, no) => cv.current!.toBlob((b) => (b ? ok(b) : no(new Error('empty'))), 'image/png'));
  const name = `aura-${weather.city.name.toLowerCase().replace(/[^a-z]+/g, '-')}.png`;
  const canShare = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([], name, { type: 'image/png' })] });
  const share = async () => { try { await navigator.share({ files: [new File([await blob()], name, { type: 'image/png' })], title: 'AURA sky postcard' }); } catch (e) { if ((e as Error).name !== 'AbortError') setNote('Sharing did not work here. Download the picture instead.'); } };
  return (
    <div className={css.card}>
      <canvas ref={cv} width={CARD.w} height={CARD.h} role="img" aria-label={`Postcard of ${weather.city.name}. It reads: ${advice.text}`} />
      <div>
        <h2>Sky Postcard</h2>
        <p>Your day as a core sample. Each layer is one hour, midnight at the bottom, in that hour's sky colour. Thicker layers suit you better.</p>
        <div className={css.acts}>
          <button className="btn" onClick={() => void blob().then((b) => { download(b, name); setNote('Postcard downloaded.'); })}><Icon name="download" size={18} />Download</button>
          {canShare && <button className="btn quiet" onClick={() => void share()}><Icon name="share" size={18} />Share</button>}
          <button className="btn quiet" onClick={() => setSeed(seed + 1)}>Redraw</button>
        </div>
        <p role="status" className={css.note}>{note}</p>
      </div>
    </div>
  );
}
