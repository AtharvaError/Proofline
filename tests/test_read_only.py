"""The public site: no names of individuals, and nothing can be written."""
import pytest

from scripts.package_vercel import coder


def test_people_are_replaced_and_firms_are_not():
    clean = coder({"RAM  KUMAR DAS": "Contractor C-1"}, {"asifahmed"})
    record = {"name": "RAM  KUMAR DAS", "id": "ramkumardas", "title": "Work by Ram  Kumar Das, Guwahati", "office": "Asif Ahmed", "email": "a@b.in", "firm": "DAS TRADERS", "n": 3}
    assert clean(record) == {"name": "Contractor C-1", "id": "Contractor C-1", "title": "Work by Contractor C-1, Guwahati", "office": "[name withheld]",
                             "email": "[withheld: contact detail]", "firm": "DAS TRADERS", "n": 3}


def test_read_only_refuses_cases_and_writes(monkeypatch):
    pytest.importorskip("fastapi")
    try:
        from backend.app import main
    except SystemExit:
        pytest.skip("No processed data")
    from fastapi.testclient import TestClient
    monkeypatch.setattr(main, "READ_ONLY", True)
    site = TestClient(main.app, base_url="http://localhost")
    assert site.get("/api/health").status_code == 200
    for method, path in (("GET", "/api/cases"), ("POST", "/api/cases"), ("DELETE", "/api/cases/1"), ("POST", "/api/cases/1/documents"), ("GET", "/api/cases/1/export")):
        assert site.request(method, path).status_code == 403, path
