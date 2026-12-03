// Today's weather for one plot (current wind, temperature, today's rain).
import { useEffect, useState } from 'react';
import type { Parcel } from '../../lib/types';
import { getTodayWeather, type TodayWeather } from '../../services/weather';

export function useTodayWeather(parcel: Parcel | undefined) {
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'error'; data?: TodayWeather }>({ status: 'loading' });
  useEffect(() => {
    if (!parcel) return;
    const ctl = new AbortController();
    setState({ status: 'loading' });
    getTodayWeather(parcel.lat, parcel.lon, ctl.signal)
      .then((data) => setState({ status: 'ready', data }))
      .catch((e) => {
        if ((e as Error).name !== 'AbortError') setState({ status: 'error' });
      });
    return () => ctl.abort();
  }, [parcel?.lat, parcel?.lon]);
  return state;
}
