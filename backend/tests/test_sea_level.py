import asyncio
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.sea_level import SeaLevelError, SeaLevelService, parse

FEED = (Path(__file__).parent / 'fixtures' / 'observations.xml').read_bytes()


def service(handler) -> SeaLevelService:
    return SeaLevelService(client=httpx.AsyncClient(transport=httpx.MockTransport(handler)), url='https://feed.test/obs')


def test_parse_keeps_only_sea_gauges_with_a_reading():
    data = parse(FEED)
    names = [s['name'] for s in data['stations']]
    # Tartu is a river gauge, Kuressaare has no gauge, Pirita has no reading this hour
    assert names == ['Pärnu', 'Virtsu']
    parnu = data['stations'][0]
    assert isinstance(parnu['levelCm'], int) and 58 < parnu['lat'] < 59
    assert data['observedAt'].endswith('+00:00')
    assert 'Keskkonnaagentuur' in data['source']


def test_parse_rejects_entities_and_junk():
    with pytest.raises(SeaLevelError):
        parse(b'<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "b">]><observations/>')
    with pytest.raises(SeaLevelError):
        parse(b'not xml')
    with pytest.raises(SeaLevelError):
        parse(b'<observations timestamp="1"></observations>')


def test_service_caches_and_falls_back_to_last_reading():
    calls = {'n': 0, 'fail': False}

    def handler(request):
        calls['n'] += 1
        return httpx.Response(500) if calls['fail'] else httpx.Response(200, content=FEED)

    s = service(handler)
    first = asyncio.run(s.get())
    assert asyncio.run(s.get()) is first and calls['n'] == 1  # cached
    s._at = 0  # cache expired
    calls['fail'] = True
    assert asyncio.run(s.get()) is first  # feed down: last reading is kept


def test_service_errors_without_any_reading():
    s = service(lambda r: httpx.Response(503))
    with pytest.raises(SeaLevelError):
        asyncio.run(s.get())


def test_sea_level_route(settings, retriever):
    app = create_app(settings, retriever, None)
    app.state.sea_level = service(lambda r: httpx.Response(200, content=FEED))
    r = TestClient(app).get('/api/sea-level')
    assert r.status_code == 200
    assert [s['name'] for s in r.json()['stations']] == ['Pärnu', 'Virtsu']
    assert 'max-age' in r.headers['cache-control']

    app.state.sea_level = service(lambda r: httpx.Response(500))
    assert TestClient(app).get('/api/sea-level').status_code == 503
