import pytest
from httpx import ASGITransport, AsyncClient

from app.main import create_app

pytestmark = pytest.mark.anyio

@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def client(monkeypatch):
    monkeypatch.delenv("RESCUEAI_FRONTEND_ORIGINS", raising=False)
    transport = ASGITransport(app=create_app())
    async with AsyncClient(transport=transport, base_url="http://testserver") as test_client:
        yield test_client


async def test_root(client):
    response = await client.get("/")
    assert response.status_code == 200
    assert response.json() == {
        "service": "RescueAI Backend",
        "version": "0.1.0",
        "module": "00",
    }


async def test_health(client):
    response = await client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "online",
        "service": "RescueAI Backend",
        "version": "0.1.0",
        "module": "00",
    }


@pytest.mark.parametrize("origin", ["http://localhost:5173", "http://127.0.0.1:5173"])
async def test_health_allows_local_frontend(client, origin):
    response = await client.get("/api/health", headers={"Origin": origin})
    assert response.headers["access-control-allow-origin"] == origin


async def test_health_does_not_allow_other_origins(client):
    response = await client.get("/api/health", headers={"Origin": "https://example.com"})
    assert "access-control-allow-origin" not in response.headers


async def test_frontend_origin_override(monkeypatch):
    origin = "http://localhost:4173"
    monkeypatch.setenv("RESCUEAI_FRONTEND_ORIGINS", f" {origin}, ")
    transport = ASGITransport(app=create_app())
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.get("/api/health", headers={"Origin": origin})
        assert response.headers["access-control-allow-origin"] == origin


async def test_docs_and_missing_route(client):
    assert (await client.get("/docs")).status_code == 200
    response = await client.get("/missing")
    assert response.status_code == 404
    assert response.json() == {"detail": "Not Found"}
