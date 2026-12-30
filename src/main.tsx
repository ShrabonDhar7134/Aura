import '@fontsource-variable/anybody/standard.css';
import '@fontsource-variable/instrument-sans/wght.css';
import './design/base.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter } from 'react-router';
import { App } from './app/App';
import { startTape } from './data/tape';
import { SHOWCASE_BUILD } from './store/store';

const base = import.meta.env.BASE_URL.replace(/\/$/, '');
const start = () => createRoot(document.getElementById('root')!).render(<StrictMode>{SHOWCASE_BUILD ? <MemoryRouter><App /></MemoryRouter> : <BrowserRouter basename={base || '/'}><App /></BrowserRouter>}</StrictMode>);
if (SHOWCASE_BUILD) void startTape().catch(() => {}).then(start); else start();
