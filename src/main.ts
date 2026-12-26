import './style.css';
import { App, type NightJob } from './ui/app.ts';
import { Bones } from './ui/start.ts';
void App;
export type { NightJob };
if (new URLSearchParams(location.search).has('bench')) void import('./ui/benchpage.ts').then(m => m.bench());
else void new Bones().start();
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  addEventListener('load', () => void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => undefined));
