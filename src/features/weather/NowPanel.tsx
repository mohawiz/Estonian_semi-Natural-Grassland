// Weather page, top: conditions right now at the chosen plot. Wind for every plot;
// live sea level from the nearest tide gauges for coastal plots.
import { useApp } from '../../app/store';
import { Icon } from '../../components/Icon';
import type { Parcel } from '../../lib/types';
import { compassPoint, kmhToMs } from '../../lib/units';
import { apiBaseUrl } from '../../services';
import { isCoastal, nearbyGauges, signedCm, useSeaLevel } from '../../services/seaLevel';
import { useTodayWeather } from './useTodayWeather';

export function NowPanel({ parcel }: { parcel: Parcel }) {
  const { t, lang } = useApp();
  const weather = useTodayWeather(parcel);
  const sea = useSeaLevel(parcel);
  const w = weather.data;
  const time = (iso: string | null) => (iso ? new Intl.DateTimeFormat(lang === 'et' ? 'et-EE' : 'en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '');

  return (
    <section className="panel now-panel" id="now" aria-labelledby="now-title">
      <h2 id="now-title">
        {t('weather.nowTitle')} · {parcel.name}
      </h2>
      <div className="now-grid">
        <div className="now-tile">
          <div className="now-head">
            <Icon name="wind" size={20} /> {t('weather.windNow')}
          </div>
          {weather.status === 'loading' ? (
            <p className="muted">{t('today.loading')}</p>
          ) : weather.status === 'error' || !w || w.windKmh === null ? (
            <p className="muted">{t('today.weatherError')}</p>
          ) : (
            <>
              <div className="now-big">
                {Math.round(kmhToMs(w.windKmh))} <span className="small">m/s</span>
              </div>
              <p className="now-line">
                {w.windFromDeg !== null && t('weather.windFrom', { dir: t(`compass.${compassPoint(w.windFromDeg)}`) })}
                {w.gustKmh !== null && (
                  <>
                    {w.windFromDeg !== null && <br />}
                    {t('weather.gusts', { ms: Math.round(kmhToMs(w.gustKmh)) })}
                  </>
                )}
              </p>
              <p className="muted small">{t('weather.windSource')}</p>
            </>
          )}
        </div>

        <div className="now-tile">
          <div className="now-head">
            <Icon name="wave" size={20} /> {t('weather.seaTitle')}
          </div>
          {!isCoastal(parcel) ? (
            <p className="muted">{t('weather.seaInland')}</p>
          ) : !apiBaseUrl ? (
            <p className="muted">{t('today.seaError')}</p>
          ) : sea.status === 'loading' ? (
            <p className="muted">{t('today.seaLoading')}</p>
          ) : sea.status !== 'ready' ? (
            <p className="muted">{t('today.seaError')}</p>
          ) : (
            (() => {
              const near = nearbyGauges(sea.data.stations, parcel.lat, parcel.lon);
              if (!near.length) return <p className="muted">{t('today.seaNoGauge')}</p>;
              const [first, ...others] = near;
              const cm = first.gauge.levelCm;
              return (
                <>
                  <div className="now-big">
                    {signedCm(cm)} <span className="small">cm</span>
                  </div>
                  <p className="now-line">
                    {t(cm > 0 ? 'today.seaAbove' : cm < 0 ? 'today.seaBelow' : 'today.seaNormal')}
                    <br />
                    {t('today.seaGauge', { gauge: first.gauge.name, km: Math.round(first.km), time: time(sea.data.observedAt) })}
                  </p>
                  {others.length > 0 && (
                    <ul className="now-list small">
                      {others.map((o) => (
                        <li key={o.gauge.name}>
                          {o.gauge.name} ({Math.round(o.km)} km): <strong>{signedCm(o.gauge.levelCm)} cm</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="muted small">{t('weather.seaSource')}</p>
                </>
              );
            })()
          )}
        </div>
      </div>
    </section>
  );
}
