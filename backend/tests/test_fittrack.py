"""FitTrack backend regression tests"""
import os
import uuid
import time
import requests
import pytest

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://body-goals-ai-6.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def auth():
    """Register a fresh user, return token and identifying info."""
    email = f"qa+{uuid.uuid4().hex[:10]}@fittrack.app"
    password = "Test1234!"
    r = requests.post(f"{API}/auth/register", json={"email": email, "password": password, "name": "QA Tester"}, timeout=20)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data.get("token") and data.get("user_id")
    return {"email": email, "password": password, "token": data["token"], "user_id": data["user_id"]}


def H(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


# ---- Health ----
def test_health(session):
    r = session.get(f"{API}/")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


# ---- Auth ----
def test_register_duplicate(auth):
    r = requests.post(f"{API}/auth/register", json={"email": auth["email"], "password": "Test1234!"}, timeout=15)
    assert r.status_code == 400


def test_login_success(auth):
    r = requests.post(f"{API}/auth/login", json={"email": auth["email"], "password": auth["password"]}, timeout=15)
    assert r.status_code == 200
    assert r.json().get("token")


def test_login_invalid():
    r = requests.post(f"{API}/auth/login", json={"email": "nope@fittrack.app", "password": "wrong"}, timeout=15)
    assert r.status_code == 401


def test_me_requires_auth():
    r = requests.get(f"{API}/auth/me", timeout=10)
    assert r.status_code == 401


def test_me_with_token(auth):
    r = requests.get(f"{API}/auth/me", headers=H(auth["token"]), timeout=10)
    assert r.status_code == 200
    body = r.json()
    assert body["email"] == auth["email"]
    assert body["user_id"] == auth["user_id"]


def test_google_session_invalid():
    r = requests.post(f"{API}/auth/google/session", json={"session_id": "invalid_xyz"}, timeout=20)
    assert r.status_code == 401


# ---- Profile / Metrics ----
def test_profile_save_and_get(auth):
    payload = {
        "age": 30, "gender": "male", "height_cm": 180, "weight_kg": 80,
        "activity_level": "moderate", "goal": "lose",
    }
    r = requests.post(f"{API}/profile", headers=H(auth["token"]), json=payload, timeout=15)
    assert r.status_code == 200, r.text
    m = r.json()["metrics"]
    # Expected: BMI 80/(1.8^2)=24.7, BMR 10*80+6.25*180-5*30+5=1780, TDEE 1780*1.55=2759
    assert m["bmi"] == 24.7
    assert m["bmr"] == 1780
    assert m["tdee"] == 2759
    assert m["calorie_targets"]["lose"] == 2259
    assert m["calorie_targets"]["maintain"] == 2759
    assert m["calorie_targets"]["gain"] == 3059
    assert m["bmi_category"] == "Normal"

    g = requests.get(f"{API}/profile", headers=H(auth["token"]), timeout=10)
    assert g.status_code == 200
    body = g.json()
    assert body["profile"]["age"] == 30
    assert body["metrics"]["bmi"] == 24.7


def test_metrics_preview_no_auth():
    payload = {"age": 25, "gender": "female", "height_cm": 165, "weight_kg": 60,
               "activity_level": "light", "goal": "maintain"}
    r = requests.post(f"{API}/metrics/preview", json=payload, timeout=10)
    assert r.status_code == 200
    assert "bmi" in r.json()


# ---- Workout ----
def test_workout_generate_requires_auth():
    r = requests.post(f"{API}/workout/generate", json={"goal": "lose"}, timeout=10)
    assert r.status_code == 401


def test_workout_generate_save_active(auth):
    payload = {"goal": "lose", "days_per_week": 3, "experience": "beginner", "equipment": "gym"}
    r = requests.post(f"{API}/workout/generate", headers=H(auth["token"]), json=payload, timeout=90)
    assert r.status_code == 200, r.text
    plan = r.json()
    assert plan.get("plan_id") and plan.get("days")
    assert len(plan["days"]) >= 1
    assert plan["days"][0]["exercises"]

    s = requests.post(f"{API}/workout/save", headers=H(auth["token"]), json={"plan": plan}, timeout=15)
    assert s.status_code == 200
    saved_id = s.json()["plan_id"]
    assert saved_id == plan["plan_id"]

    a = requests.get(f"{API}/workout/active", headers=H(auth["token"]), timeout=10)
    assert a.status_code == 200
    assert a.json()["plan"]["plan_id"] == saved_id
