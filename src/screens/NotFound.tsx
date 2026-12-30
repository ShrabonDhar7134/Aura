import { Link } from 'react-router';
import { Sky } from '../components/Ground';
import { Headline } from '../components/Headline';

export function NotFound() {
  return <Sky tall><Headline text="Nothing but sky here." focusId="title" size="mid" lines={2} /><p style={{ margin: '12px 0 22px' }}>That page does not exist.</p><Link className="btn" to="/">Go to Now</Link></Sky>;
}
