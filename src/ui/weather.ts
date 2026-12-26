// Optional real weather. The place is kept in this browser only: not in the book, not in an export, not in the repository.
const KEY = 'terrarium.place',
  LAST = 'terrarium.sky';
export interface Place {
  lat: number;
  lon: number;
  name: string;
}
export const place = (): Place | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
};
export const setPlace = (p: Place | null) => {
  try {
    if (p) localStorage.setItem(KEY, JSON.stringify({ ...p, lat: Math.round(p.lat * 10) / 10, lon: Math.round(p.lon * 10) / 10 }));
    else {
      localStorage.removeItem(KEY);
      localStorage.removeItem(LAST);
    }
  } catch {
    /* private mode */
  }
};
export const locate = (): Promise<Place> =>
  new Promise((ok, no) =>
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(
          p => ok({ lat: p.coords.latitude, lon: p.coords.longitude, name: 'here' }),
          () => no(new Error('The phone would not say where it is.')),
          { timeout: 12000, maximumAge: 864e5 },
        )
      : no(new Error('This device cannot tell where it is.')),
  );
export async function find(q: string): Promise<Place[]> {
  const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=5&language=en&name=' + encodeURIComponent(q));
  if (!r.ok) throw new Error('No answer from the weather service.');
  const j = await r.json();
  return (j.results ?? []).map((x: any) => ({
    lat: x.latitude,
    lon: x.longitude,
    name: [x.name, x.admin1, x.country_code].filter(Boolean).join(', '),
  }));
}
/** yesterday's weather as a nudge for tonight. Without a connection the last known sky is used, then nothing. */
export async function weatherNow(): Promise<{ rain: number; temp: number; text: string } | null> {
  const p = place();
  if (!p) return null;
  try {
    const c = new AbortController(),
      t = setTimeout(() => c.abort(), 6000),
      r = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&daily=temperature_2m_mean,precipitation_sum&past_days=14&forecast_days=1&timezone=auto`,
        { signal: c.signal },
      );
    clearTimeout(t);
    if (!r.ok) throw 0;
    const d = (await r.json()).daily,
      T: number[] = d.temperature_2m_mean.filter((v: any) => v !== null),
      P: number[] = d.precipitation_sum.filter((v: any) => v !== null),
      mean = T.slice(0, -1).reduce((a, b) => a + b, 0) / Math.max(1, T.length - 1),
      dt = T[T.length - 1] - mean,
      mm = P[P.length - 1] ?? 0;
    const o = {
      rain: Math.max(-0.12, Math.min(0.2, (mm - 2) * 0.03)),
      temp: Math.max(-0.07, Math.min(0.07, dt * 0.012)),
      text: `${Math.round(T[T.length - 1])}°, ${mm < 0.2 ? 'dry' : mm < 4 ? 'some rain' : 'wet'}`,
    };
    localStorage.setItem(LAST, JSON.stringify(o));
    return o;
  } catch {
    try {
      const o = JSON.parse(localStorage.getItem(LAST) ?? 'null');
      return o ? { ...o, rain: o.rain / 2, temp: o.temp / 2 } : null;
    } catch {
      return null;
    }
  }
}
export const lastSky = (): string | null => {
  try {
    return JSON.parse(localStorage.getItem(LAST) ?? 'null')?.text ?? null;
  } catch {
    return null;
  }
};
