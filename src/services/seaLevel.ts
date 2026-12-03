// Live sea level for coastal meadows, from the Estonian Environment Agency's tide
// gauges. The backend fetches the feed (browsers cannot read it directly); the
// app picks the nearest gauge itself, so the plot's location never leaves the device.
import { useEffect, useState } from 'react';
import type { Parcel } from '../lib/types';
import { apiBaseUrl } from '.';

export interface SeaGauge {
  name: string;
  lat: number;
  lon: number;
  /** Centimetres in the EH2000 system: 0 is the long-term mean sea level. */
  levelCm: number;
}

export interface SeaLevelData {
  observedAt: string | null;
  source: string;
  stations: SeaGauge[];
}

/** Beyond this, a gauge says little about the plot's shore. */
export const MAX_GAUGE_KM = 60;

export function isCoastal(p: Parcel | undefined): boolean {
  return !!p && (p.communityType === 'coastal-meadow' || !!p.pria?.coastalExtra);
}

export function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Gauges within MAX_GAUGE_KM of the point, nearest first. */
export function nearbyGauges(stations: SeaGauge[], lat: number, lon: number, limit = 3): { gauge: SeaGauge; km: number }[] {
  return stations
    .map((g) => ({ gauge: g, km: distanceKm(lat, lon, g.lat, g.lon) }))
    .filter((x) => x.km <= MAX_GAUGE_KM)
    .sort((a, b) => a.km - b.km)
    .slice(0, limit);
}

export function nearestGauge(stations: SeaGauge[], lat: number, lon: number): { gauge: SeaGauge; km: number } | null {
  return nearbyGauges(stations, lat, lon, 1)[0] ?? null;
}

/** "+41", "−12", "0": sea level with its sign, for display. */
export function signedCm(cm: number): string {
  return `${cm > 0 ? '+' : cm < 0 ? '−' : ''}${Math.abs(cm)}`;
}

export async function fetchSeaLevel(base: string, signal?: AbortSignal): Promise<SeaLevelData | null> {
  try {
    const res = await fetch(`${base}/api/sea-level`, { signal });
    if (!res.ok) return null;
    const json = (await res.json()) as SeaLevelData;
    return json && Array.isArray(json.stations) ? json : null;
  } catch {
    return null; // backend asleep or feed down: the card simply says so
  }
}

export type SeaLevelState = { status: 'off' } | { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: SeaLevelData };

/** Sea level for a coastal plot; 'off' for inland plots or when no backend is configured. */
export function useSeaLevel(parcel: Parcel | undefined): SeaLevelState {
  const wanted = Boolean(apiBaseUrl) && isCoastal(parcel);
  const [state, setState] = useState<SeaLevelState>({ status: wanted ? 'loading' : 'off' });
  useEffect(() => {
    if (!wanted || !apiBaseUrl) return setState({ status: 'off' });
    const c = new AbortController();
    setState({ status: 'loading' });
    void fetchSeaLevel(apiBaseUrl, c.signal).then((data) => {
      if (!c.signal.aborted) setState(data ? { status: 'ready', data } : { status: 'error' });
    });
    return () => c.abort();
  }, [wanted]);
  return state;
}
