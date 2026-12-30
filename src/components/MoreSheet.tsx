import { Link } from 'react-router';
import { SCREENS } from '../app/routes';
import { alerts } from '../engine';
import { useStore } from '../store/store';
import { Icon } from './Icon';
import css from './MoreSheet.module.css';
import { Sheet } from './Sheet';

export function MoreSheet() {
  const { panel, set, weather, now, units } = useStore();
  const n = panel === 'more' && weather ? alerts(weather, now, units).filter((a) => a.when !== 'tomorrow').length : 0;
  const close = () => set({ panel: 'none' });
  return (
    <Sheet open={panel === 'more'} onClose={close} label="More screens">
      <ul className={css.list}>
        {SCREENS.slice(4).map((s) => <li key={s.path}><Link to={s.path} onClick={close}><Icon name={s.icon} size={26} /><b>{s.name}</b><span>{s.path === '/alerts' && n ? `${n} ${n === 1 ? 'notice' : 'notices'} today` : s.hint}</span></Link></li>)}
        <li><button onClick={() => set({ panel: 'command' })}><Icon name="search" size={26} /><b>Search</b><span>Every city, feature and demo</span></button></li>
      </ul>
    </Sheet>
  );
}
