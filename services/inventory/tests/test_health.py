"""HTTP-level tests through Django's test client — the whole stack, URL routing included.

No Docker: DATABASE_URL is forced to a closed port (tests/env_defaults.py), so the path a unit
test can reach is the one that matters most for an orchestrator — the database being DOWN.
The healthy path needs a real database and lives in tests/integration/.
"""

import pytest
from django.test import Client


@pytest.fixture
def client() -> Client:
    return Client()


def test_health_is_503_and_unhealthy_when_the_database_is_down(client, django_db_blocker):
    with django_db_blocker.unblock():  # let the view try — and fail — to reach the database
        response = client.get("/health")
    assert response.status_code == 503
    assert response.json() == {"status": "unhealthy", "services": {"database": "down"}}


# The logic behind the route is a plain function (core/health.py), so the HEALTHY answer is
# testable without a database too — the route only wires database_status() into report().
def test_report_up_is_200_and_healthy():
    from core.health import report

    assert report("up") == (200, {"status": "healthy", "services": {"database": "up"}})


def test_report_down_is_503_and_unhealthy():
    from core.health import report

    assert report("down") == (503, {"status": "unhealthy", "services": {"database": "down"}})


def test_openapi_documents_the_health_route(client):
    response = client.get("/openapi.json")
    assert response.status_code == 200
    doc = response.json()
    assert doc["info"]["title"] == "inventory"
    responses = doc["paths"]["/health"]["get"]["responses"]
    assert {"200", "503"} <= responses.keys()


def test_an_unknown_route_is_404(client):
    assert client.get("/nope").status_code == 404
