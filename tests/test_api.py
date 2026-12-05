import os
import tempfile
from datetime import date, datetime, time
from pathlib import Path

os.environ["DATABASE_URL"] = os.getenv("TEST_DATABASE_URL") or "sqlite:///" + os.path.join(tempfile.mkdtemp(), "test.db").replace("\\", "/")
os.environ.pop("RENDER", None)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from backend_api import security  # noqa: E402
from backend_api.db import Organization  # noqa: E402
from backend_api.logic import arrival_status, day_status  # noqa: E402
from backend_api.main import app  # noqa: E402

FIX = Path(__file__).parent / "fixtures"
LENA, OTHER = (FIX / "lena.jpg").read_bytes(), (FIX / "other.jpg").read_bytes()


@pytest.fixture(autouse=True)
def _no_rate_limit():
    security._hits.clear()


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def h(token):
    return {"Authorization": f"Bearer {token}"}


def signup(client, email, sector="office"):
    r = client.post("/auth/signup", json={"org_name": f"Org {email}", "sector": sector, "timezone": "Asia/Karachi",
                                          "name": "Owner Person", "email": email, "password": "correct-horse"})
    assert r.status_code == 200, r.text
    return r.json()


def test_full_flow(client):
    s = signup(client, "owner@a.example.com")
    admin = s["token"]
    assert s["user"]["role"] == "owner" and s["org"]["join_code"]

    # login is case-insensitive on email; wrong password rejected
    assert client.post("/auth/login", json={"email": "OWNER@a.example.com", "password": "correct-horse"}).status_code == 200
    assert client.post("/auth/login", json={"email": "owner@a.example.com", "password": "nope-nope"}).status_code == 401
    assert client.post("/auth/signup", json={"org_name": "Dup Org", "sector": "office", "name": "Dup",
                                             "email": "owner@a.example.com", "password": "12345678"}).status_code == 409

    dept = client.post("/org/departments", json={"name": "Engineering"}, headers=h(admin)).json()

    # member joins with invite code -> pending -> blocked until approved
    info = client.get(f"/auth/join/{s['org']['join_code'].lower()}").json()
    assert info["departments"][0]["name"] == "Engineering"
    j = client.post("/auth/join", json={"join_code": s["org"]["join_code"], "name": "Lena Joiner",
                                        "email": "lena@a.example.com", "password": "password1", "department_id": dept["id"]}).json()
    assert j["user"]["status"] == "pending"
    assert client.get("/me/calendar", headers=h(j["token"])).status_code == 403
    assert client.get("/auth/me", headers=h(j["token"])).status_code == 200
    assert client.get("/members", headers=h(j["token"])).status_code == 403
    lena_id = j["user"]["id"]
    assert client.post(f"/members/{lena_id}/approve", headers=h(admin)).json()["status"] == "active"

    # admin-created member + face enrollment
    other = client.post("/members", json={"name": "Other Person", "email": "other@a.example.com", "password": "password1",
                                          "department_id": dept["id"]}, headers=h(admin)).json()
    r = client.post(f"/members/{lena_id}/face", files={"image": ("a.jpg", LENA, "image/jpeg")}, headers=h(admin))
    assert r.status_code == 200 and r.json()["enrolled"], r.text
    bad = client.post(f"/members/{other['id']}/face", files={"image": ("x.jpg", b"not an image", "image/jpeg")},
                      headers=h(admin))
    assert bad.status_code == 422

    # kiosk: token is kiosk-only, recognises enrolled faces, rejects strangers
    kiosk = client.post("/kiosk/session", headers=h(admin)).json()["token"]
    assert client.get("/members", headers=h(kiosk)).status_code == 403
    assert client.get("/kiosk/me", headers=h(kiosk)).json()["enrolled"] == 1
    hit = client.post("/kiosk/identify", files={"frame": ("f.jpg", LENA, "image/jpeg")}, headers=h(kiosk)).json()
    assert hit["result"] == "checked_in" and hit["name"] == "Lena Joiner", hit
    again = client.post("/kiosk/identify", files={"frame": ("f.jpg", LENA, "image/jpeg")}, headers=h(kiosk)).json()
    assert again["result"] == "already"
    miss = client.post("/kiosk/identify", files={"frame": ("f.jpg", OTHER, "image/jpeg")}, headers=h(kiosk)).json()
    assert miss["result"] == "unknown"

    # member sees own calendar with today's stamp
    cal = client.get("/me/calendar?days=30", headers=h(j["token"])).json()
    assert cal["days"][-1]["status"] in ("present", "late") and cal["stats"]["expected"] >= 1

    # analytics + register + reports
    ov = client.get("/analytics/overview?days=30", headers=h(admin)).json()
    assert ov["members"] == 2 and ov["today"]["present"] + ov["today"]["late"] == 1
    assert ov["departments"][0]["name"] == "Engineering"
    hm = client.get("/analytics/heatmap?days=60", headers=h(admin)).json()
    assert [g["name"] for g in hm["groups"]] == ["Everyone", "Engineering"] and len(hm["groups"][0]["days"]) == 60
    reg = client.get("/attendance/day", headers=h(admin)).json()
    assert {r["name"] for r in reg["rows"]} == {"Lena Joiner", "Other Person"}
    csv = client.get("/attendance/export", headers=h(admin))
    assert csv.status_code == 200 and "Lena Joiner" in csv.text
    summ = client.get("/attendance/summary", headers=h(admin)).json()
    assert len(summ["rows"]) == 2

    # manual mark, then validation
    today = reg["date"]
    ok = client.put("/attendance/manual", json={"user_id": other["id"], "day": today, "check_in": "08:00",
                                                "note": "Forgot to scan"}, headers=h(admin))
    assert ok.status_code == 200 and ok.json()["status"] == "present"
    assert client.put("/attendance/manual", json={"user_id": other["id"], "day": "2999-01-01", "check_in": "08:00"},
                      headers=h(admin)).status_code == 422

    # revoking kiosks invalidates the device token
    client.post("/kiosk/revoke", headers=h(admin))
    assert client.get("/kiosk/me", headers=h(kiosk)).status_code == 401

    # settings validation
    assert client.patch("/org", json={"start_time": "18:00", "end_time": "09:00"}, headers=h(admin)).status_code == 422
    assert client.patch("/org", json={"working_days": [0, 1, 2, 3, 4, 5]}, headers=h(admin)).json()["working_days"] == [0, 1, 2, 3, 4, 5]

    # disabled accounts lose access immediately
    client.patch(f"/members/{lena_id}", json={"status": "disabled"}, headers=h(admin))
    assert client.get("/auth/me", headers=h(j["token"])).status_code == 401


def test_orgs_are_isolated(client):
    a = signup(client, "iso-a@x.example.com")
    b = signup(client, "iso-b@x.example.com", sector="school")
    m = client.post("/members", json={"name": "Alice", "email": "alice@x.example.com", "password": "password1"},
                    headers=h(a["token"])).json()
    assert client.get(f"/members/{m['id']}", headers=h(b["token"])).status_code == 404
    assert client.patch(f"/members/{m['id']}", json={"name": "Hacked"}, headers=h(b["token"])).status_code == 404
    assert client.get("/members", headers=h(b["token"])).json()[0]["email"] == "iso-b@x.example.com"


def test_owner_protected_and_tokens_checked(client):
    s = signup(client, "own2@x.example.com")
    adm = client.post("/members", json={"name": "Second Admin", "email": "adm2@x.example.com", "password": "password1",
                                        "role": "admin"}, headers=h(s["token"])).json()
    t = client.post("/auth/login", json={"email": "adm2@x.example.com", "password": "password1"}).json()["token"]
    assert client.patch(f"/members/{s['user']['id']}", json={"status": "disabled"}, headers=h(t)).status_code == 403
    assert client.delete(f"/members/{adm['id']}", headers=h(t)).status_code == 403  # self
    assert client.get("/members", headers={"Authorization": "Bearer forged.token.here"}).status_code == 401
    assert client.get("/members").status_code == 401


def test_rate_limit(client):
    codes = [client.post("/auth/login", json={"email": "nobody@x.example.com", "password": "x"}).status_code for _ in range(11)]
    assert codes[-1] == 429


def test_day_rules():
    org = Organization(start_time=time(9), end_time=time(17), late_after_minutes=10, working_days="0,1,2,3,4")
    assert arrival_status(org, time(9, 10)) == "present"
    assert arrival_status(org, time(9, 11)) == "late"
    monday, saturday = date(2026, 12, 7), date(2026, 12, 12)
    joined = date(2026, 12, 1)
    assert day_status(org, monday, None, joined, datetime(2026, 12, 7, 10)) == "pending"
    assert day_status(org, monday, None, joined, datetime(2026, 12, 7, 18)) == "absent"
    assert day_status(org, saturday, None, joined, datetime(2026, 12, 14, 10)) == "off"
    assert day_status(org, monday, None, date(2026, 12, 8), datetime(2026, 12, 9, 10)) == "none"
