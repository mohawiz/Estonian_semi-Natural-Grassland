"""Live sea level at Estonia's coastal tide gauges, for coastal meadow managers.

The Estonian Environment Agency publishes hourly observations as open data
(ilmateenistus.ee). Its feed cannot be read from a browser on another site, so
this server fetches it, keeps only the sea gauges and caches the result for a
few minutes. No farmer data is involved: the app picks the nearest gauge itself.

Levels are in centimetres in the EH2000 height system: 0 is the long-term mean
sea level, +50 means the sea is half a metre higher than usual."""
import logging
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

import httpx

log = logging.getLogger(__name__)

FEED_URL = 'https://www.ilmateenistus.ee/ilma_andmed/xml/observations.php'
SOURCE = 'Keskkonnaagentuur (ilmateenistus.ee)'

# The feed also has river and groundwater gauges; these are the sea gauges.
SEA_GAUGES = {
    'Dirhami', 'Haapsalu sadam', 'Heltermaa', 'Häädemeeste', 'Kunda', 'Loksa', 'Mõntu',
    'Narva-Jõesuu', 'Paldiski (Põhjasadam)', 'Pirita', 'Pärnu', 'Ristna', 'Roomassaare',
    'Ruhnu', 'Virtsu',
}


class SeaLevelError(RuntimeError):
    pass


def _num(text: str | None) -> float | None:
    try:
        return float(text) if text and text.strip() else None
    except ValueError:
        return None


def parse(xml: bytes) -> dict:
    if b'<!DOCTYPE' in xml[:2000] or b'<!ENTITY' in xml:
        raise SeaLevelError('unexpected XML')  # the feed never declares entities
    try:
        root = ET.fromstring(xml)
    except ET.ParseError as e:
        raise SeaLevelError(f'could not read the feed: {e}') from e
    stamp = _num(root.get('timestamp'))
    stations = []
    for s in root.findall('station'):
        name = (s.findtext('name') or '').strip()
        if name not in SEA_GAUGES:
            continue
        level, lat, lon = _num(s.findtext('waterlevel_eh2000')), _num(s.findtext('latitude')), _num(s.findtext('longitude'))
        if level is None or lat is None or lon is None:
            continue  # gauge temporarily without a reading
        stations.append({'name': name, 'lat': round(lat, 5), 'lon': round(lon, 5), 'levelCm': round(level)})
    if not stations:
        raise SeaLevelError('no sea gauges in the feed')
    observed = datetime.fromtimestamp(stamp, timezone.utc).isoformat(timespec='seconds') if stamp else None
    return {'observedAt': observed, 'source': SOURCE, 'stations': sorted(stations, key=lambda x: x['name'])}


class SeaLevelService:
    TTL = 600  # seconds; the feed updates hourly

    def __init__(self, client: httpx.AsyncClient | None = None, url: str = FEED_URL):
        self._client = client
        self._url = url
        self._cached: dict | None = None
        self._at = 0.0

    async def get(self) -> dict:
        if self._cached and time.monotonic() - self._at < self.TTL:
            return self._cached
        try:
            client = self._client or httpx.AsyncClient(timeout=15, headers={'User-Agent': 'grassland-assistant'})
            try:
                r = await client.get(self._url)
            finally:
                if self._client is None:
                    await client.aclose()
            if r.status_code != 200:
                raise SeaLevelError(f'feed answered {r.status_code}')
            data = parse(r.content)
        except (httpx.HTTPError, SeaLevelError) as e:
            log.warning('Sea level feed failed: %s', e)
            if self._cached:  # better a slightly old reading than none; the app shows its time
                return self._cached
            raise SeaLevelError('Sea level is not available right now.') from e
        self._cached, self._at = data, time.monotonic()
        return data
