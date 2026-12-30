import { Headline } from '../components/Headline';
import { Sky } from '../components/Ground';
import { useStore } from '../store/store';
import { Trouble } from './Now';

/** Shown by any screen that needs a forecast and has none. */
export function NoWeather({ title }: { title: string }) {
  const { status } = useStore();
  return <Sky tall><Headline text={status === 'loading' ? 'Reading the sky.' : `${title} needs a forecast.`} focusId="title" size="mid" lines={2} />{status === 'error' && <Trouble />}</Sky>;
}
