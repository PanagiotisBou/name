from fastapi import FastAPI, APIRouter, HTTPException, Header, Request
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import json
import re
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Literal
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt
import httpx

from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Env
MONGO_URL = os.environ['MONGO_URL']
DB_NAME = os.environ['DB_NAME']
JWT_SECRET = os.environ['JWT_SECRET']
EMERGENT_LLM_KEY = os.environ['EMERGENT_LLM_KEY']
JWT_ALGO = "HS256"
JWT_EXP_DAYS = 7

# Mongo
client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


# -------------------- Helpers --------------------
def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def make_jwt(user_id: str) -> str:
    payload = {
        "user_id": user_id,
        "exp": now_utc() + timedelta(days=JWT_EXP_DAYS),
        "iat": now_utc(),
        "kind": "jwt",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


async def get_current_user(authorization: Optional[str]) -> dict:
    """Resolve user from Authorization: Bearer <token>. Token can be JWT or Google session_token."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = authorization.split(" ", 1)[1].strip()

    # Try JWT first
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
        user = await db.users.find_one({"user_id": payload["user_id"]}, {"_id": 0})
        if user:
            return user
    except jwt.PyJWTError:
        pass

    # Try Google session token
    sess = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if sess:
        exp = sess.get("expires_at")
        if exp:
            if isinstance(exp, str):
                try:
                    exp = datetime.fromisoformat(exp)
                except Exception:
                    exp = None
            if exp and exp.tzinfo is None:
                exp = exp.replace(tzinfo=timezone.utc)
            if exp and exp < now_utc():
                raise HTTPException(status_code=401, detail="Session expired")
        user = await db.users.find_one({"user_id": sess["user_id"]}, {"_id": 0})
        if user:
            return user

    raise HTTPException(status_code=401, detail="Invalid or expired token")


# -------------------- Models --------------------
class RegisterReq(BaseModel):
    email: EmailStr
    password: str
    name: Optional[str] = None


class LoginReq(BaseModel):
    email: EmailStr
    password: str


class AuthResp(BaseModel):
    token: str
    user_id: str
    email: str
    name: Optional[str] = None
    picture: Optional[str] = None


class GoogleSessionReq(BaseModel):
    session_id: str


class ProfileReq(BaseModel):
    age: int
    gender: Literal["male", "female"]
    height_cm: float
    weight_kg: float
    activity_level: Literal["sedentary", "light", "moderate", "active", "very_active"]
    goal: Literal["lose", "maintain", "gain", "custom"]
    custom_calories: Optional[int] = None


class WorkoutGenReq(BaseModel):
    goal: Literal["lose", "maintain", "gain"]
    days_per_week: int = 4
    experience: Literal["beginner", "intermediate", "advanced"] = "beginner"
    equipment: Literal["gym", "home", "bodyweight"] = "gym"
    focus: Optional[str] = None  # e.g., "upper body", "full body"


class Exercise(BaseModel):
    name: str
    sets: int
    reps: str
    rest_seconds: int
    notes: Optional[str] = ""


class WorkoutDay(BaseModel):
    day: int
    title: str
    exercises: List[Exercise]


class WorkoutPlan(BaseModel):
    plan_id: str = Field(default_factory=lambda: f"plan_{uuid.uuid4().hex[:12]}")
    title: str
    goal: str
    days_per_week: int
    experience: str
    equipment: str
    days: List[WorkoutDay]


class SaveWorkoutReq(BaseModel):
    plan: WorkoutPlan


# -------------------- Calculators --------------------
ACTIVITY_MULT = {
    "sedentary": 1.2,
    "light": 1.375,
    "moderate": 1.55,
    "active": 1.725,
    "very_active": 1.9,
}


def calc_bmr(weight_kg: float, height_cm: float, age: int, gender: str) -> float:
    # Mifflin-St Jeor
    if gender == "male":
        return 10 * weight_kg + 6.25 * height_cm - 5 * age + 5
    return 10 * weight_kg + 6.25 * height_cm - 5 * age - 161


def calc_metrics(p: dict) -> dict:
    h_m = p["height_cm"] / 100.0
    bmi = round(p["weight_kg"] / (h_m * h_m), 1)
    bmr = round(calc_bmr(p["weight_kg"], p["height_cm"], p["age"], p["gender"]))
    tdee = round(bmr * ACTIVITY_MULT.get(p["activity_level"], 1.2))

    if bmi < 18.5:
        bmi_cat = "Underweight"
    elif bmi < 25:
        bmi_cat = "Normal"
    elif bmi < 30:
        bmi_cat = "Overweight"
    else:
        bmi_cat = "Obese"

    targets = {
        "maintain": tdee,
        "lose": max(1200, tdee - 500),
        "gain": tdee + 300,
    }
    return {
        "bmi": bmi,
        "bmi_category": bmi_cat,
        "bmr": bmr,
        "tdee": tdee,
        "calorie_targets": targets,
    }


# -------------------- Auth Routes --------------------
@api_router.post("/auth/register", response_model=AuthResp)
async def register(body: RegisterReq):
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    user = {
        "user_id": user_id,
        "email": body.email.lower(),
        "name": body.name or body.email.split("@")[0],
        "password_hash": hash_password(body.password),
        "auth_provider": "email",
        "picture": None,
        "created_at": now_utc(),
    }
    await db.users.insert_one(user)
    token = make_jwt(user_id)
    return AuthResp(token=token, user_id=user_id, email=user["email"], name=user["name"])


@api_router.post("/auth/login", response_model=AuthResp)
async def login(body: LoginReq):
    user = await db.users.find_one({"email": body.email.lower()}, {"_id": 0})
    if not user or not user.get("password_hash") or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = make_jwt(user["user_id"])
    return AuthResp(token=token, user_id=user["user_id"], email=user["email"], name=user.get("name"), picture=user.get("picture"))


@api_router.post("/auth/google/session", response_model=AuthResp)
async def google_session(body: GoogleSessionReq):
    async with httpx.AsyncClient(timeout=15) as hc:
        r = await hc.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": body.session_id},
        )
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid Google session")
    data = r.json()
    email = data["email"].lower()
    name = data.get("name")
    picture = data.get("picture")
    session_token = data["session_token"]

    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        user = {
            "user_id": user_id,
            "email": email,
            "name": name or email.split("@")[0],
            "password_hash": None,
            "auth_provider": "google",
            "picture": picture,
            "created_at": now_utc(),
        }
        await db.users.insert_one(user)
    else:
        # update name/picture if changed
        await db.users.update_one(
            {"user_id": user["user_id"]},
            {"$set": {"name": name or user.get("name"), "picture": picture or user.get("picture")}},
        )

    await db.user_sessions.update_one(
        {"session_token": session_token},
        {"$set": {
            "session_token": session_token,
            "user_id": user["user_id"],
            "expires_at": now_utc() + timedelta(days=7),
            "created_at": now_utc(),
        }},
        upsert=True,
    )
    return AuthResp(
        token=session_token,
        user_id=user["user_id"],
        email=email,
        name=name or user.get("name"),
        picture=picture or user.get("picture"),
    )


@api_router.get("/auth/me")
async def me(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    return {
        "user_id": user["user_id"],
        "email": user["email"],
        "name": user.get("name"),
        "picture": user.get("picture"),
    }


@api_router.post("/auth/logout")
async def logout(authorization: Optional[str] = Header(None)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        await db.user_sessions.delete_one({"session_token": token})
    return {"ok": True}


# -------------------- Profile / Metrics --------------------
@api_router.post("/profile")
async def save_profile(body: ProfileReq, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    profile = body.model_dump()
    profile["user_id"] = user["user_id"]
    profile["updated_at"] = now_utc()
    metrics = calc_metrics(profile)
    profile["metrics"] = metrics
    await db.profiles.update_one(
        {"user_id": user["user_id"]},
        {"$set": profile},
        upsert=True,
    )
    return {"profile": {k: v for k, v in profile.items() if k != "_id"}, "metrics": metrics}


@api_router.get("/profile")
async def get_profile(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    p = await db.profiles.find_one({"user_id": user["user_id"]}, {"_id": 0})
    if not p:
        return {"profile": None, "metrics": None}
    return {"profile": p, "metrics": p.get("metrics")}


@api_router.post("/metrics/preview")
async def metrics_preview(body: ProfileReq):
    return calc_metrics(body.model_dump())


# -------------------- Workout Plan --------------------
def fallback_plan(req: WorkoutGenReq) -> WorkoutPlan:
    """Deterministic plan if AI fails."""
    base = {
        "lose": [
            ("Full Body Strength", [("Goblet Squat", 3, "12-15"), ("Push Up", 3, "10-15"), ("Bent-over Row", 3, "10-12"), ("Plank", 3, "45s")]),
            ("HIIT Conditioning", [("Burpees", 4, "20s"), ("Mountain Climbers", 4, "30s"), ("Jumping Jacks", 4, "30s"), ("Rest", 4, "30s")]),
            ("Lower Body", [("Back Squat", 4, "10-12"), ("Romanian Deadlift", 3, "10"), ("Walking Lunges", 3, "12/leg"), ("Calf Raise", 3, "15")]),
            ("Upper Body Pump", [("Bench Press", 3, "10"), ("Pull Ups", 3, "AMRAP"), ("Shoulder Press", 3, "10"), ("Bicep Curl", 3, "12")]),
        ],
        "maintain": [
            ("Push Day", [("Bench Press", 4, "8-10"), ("Overhead Press", 3, "8-10"), ("Incline DB Press", 3, "10"), ("Tricep Pushdown", 3, "12")]),
            ("Pull Day", [("Deadlift", 4, "5"), ("Pull Up", 4, "8-10"), ("Barbell Row", 3, "8-10"), ("Bicep Curl", 3, "12")]),
            ("Leg Day", [("Back Squat", 4, "8"), ("Leg Press", 3, "10"), ("Leg Curl", 3, "12"), ("Standing Calf Raise", 4, "15")]),
            ("Full Body Accessory", [("Dumbbell Snatch", 3, "8/side"), ("Push Up", 3, "AMRAP"), ("Plank", 3, "60s"), ("Hanging Leg Raise", 3, "12")]),
        ],
        "gain": [
            ("Heavy Push", [("Barbell Bench Press", 5, "5"), ("Overhead Press", 4, "6"), ("Incline DB Press", 3, "8"), ("Dips", 3, "AMRAP")]),
            ("Heavy Pull", [("Deadlift", 5, "5"), ("Weighted Pull Up", 4, "6"), ("Barbell Row", 4, "6-8"), ("Barbell Curl", 3, "8")]),
            ("Heavy Legs", [("Back Squat", 5, "5"), ("Romanian Deadlift", 4, "6"), ("Bulgarian Split Squat", 3, "8/leg"), ("Calf Raise", 4, "10")]),
            ("Hypertrophy Upper", [("DB Bench", 4, "10"), ("Cable Row", 4, "10"), ("Lateral Raise", 4, "12"), ("Hammer Curl", 3, "10")]),
        ],
    }
    days_list = base.get(req.goal, base["maintain"])
    n = min(max(req.days_per_week, 1), len(days_list))
    days = []
    for i in range(n):
        title, exs = days_list[i]
        days.append(WorkoutDay(
            day=i + 1,
            title=title,
            exercises=[Exercise(name=e[0], sets=e[1], reps=e[2], rest_seconds=60, notes="") for e in exs],
        ))
    return WorkoutPlan(
        title=f"{req.goal.title()} Plan",
        goal=req.goal,
        days_per_week=n,
        experience=req.experience,
        equipment=req.equipment,
        days=days,
    )


@api_router.post("/workout/generate", response_model=WorkoutPlan)
async def generate_workout(body: WorkoutGenReq, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)

    system = (
        "You are an elite certified strength & conditioning coach. "
        "Generate concise, safe, science-based workout plans in STRICT JSON only. "
        "No markdown, no commentary. Output must be valid JSON matching the schema requested."
    )

    schema_hint = (
        '{"title": string, "goal": string, "days_per_week": int, "experience": string, "equipment": string, '
        '"days": [{"day": int, "title": string, "exercises": [{"name": string, "sets": int, "reps": string, "rest_seconds": int, "notes": string}]}]}'
    )

    prompt = (
        f"Create a {body.days_per_week}-day per week workout plan for goal='{body.goal}', "
        f"experience='{body.experience}', equipment='{body.equipment}'."
        f"{(' Focus: ' + body.focus) if body.focus else ''} "
        f"Each day should have 4-6 exercises with realistic sets, rep ranges (string like '8-10' or 'AMRAP'), "
        f"rest_seconds (30-180), and a short coaching note. Reply ONLY with JSON matching: {schema_hint}"
    )

    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"workout-{user['user_id']}-{uuid.uuid4().hex[:6]}",
            system_message=system,
        ).with_model("anthropic", "claude-sonnet-4-5-20250929")

        ai_text = await chat.send_message(UserMessage(text=prompt))
        # Strip code fences if present
        cleaned = ai_text.strip()
        if cleaned.startswith("```"):
            cleaned = re.sub(r"^```(?:json)?", "", cleaned).strip()
            if cleaned.endswith("```"):
                cleaned = cleaned[:-3].strip()
        # Extract JSON
        match = re.search(r"\{[\s\S]*\}", cleaned)
        data = json.loads(match.group(0) if match else cleaned)
        data.setdefault("goal", body.goal)
        data.setdefault("days_per_week", body.days_per_week)
        data.setdefault("experience", body.experience)
        data.setdefault("equipment", body.equipment)
        plan = WorkoutPlan(**data)
        return plan
    except Exception as e:
        logger.exception(f"AI workout generation failed: {e}; using fallback")
        return fallback_plan(body)


@api_router.post("/workout/save")
async def save_workout(body: SaveWorkoutReq, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    doc = body.plan.model_dump()
    doc["user_id"] = user["user_id"]
    doc["updated_at"] = now_utc()
    await db.workout_plans.update_one(
        {"user_id": user["user_id"], "plan_id": doc["plan_id"]},
        {"$set": doc},
        upsert=True,
    )
    # also mark as active
    await db.users.update_one(
        {"user_id": user["user_id"]},
        {"$set": {"active_plan_id": doc["plan_id"]}},
    )
    return {"ok": True, "plan_id": doc["plan_id"]}


@api_router.get("/workout/active")
async def get_active_workout(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    active_id = user.get("active_plan_id")
    if not active_id:
        # return most recent
        plan = await db.workout_plans.find_one({"user_id": user["user_id"]}, {"_id": 0}, sort=[("updated_at", -1)])
    else:
        plan = await db.workout_plans.find_one({"user_id": user["user_id"], "plan_id": active_id}, {"_id": 0})
    return {"plan": plan}


@api_router.get("/workout/list")
async def list_workouts(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    plans = await db.workout_plans.find({"user_id": user["user_id"]}, {"_id": 0}).sort("updated_at", -1).to_list(50)
    return {"plans": plans}


# -------------------- Health --------------------
@api_router.get("/")
async def root():
    return {"status": "ok", "app": "FitTrack"}


# -------------------- App setup --------------------
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.user_sessions.create_index("session_token", unique=True)
    await db.user_sessions.create_index("user_id")
    await db.user_sessions.create_index("expires_at", expireAfterSeconds=0)
    await db.profiles.create_index("user_id", unique=True)
    await db.workout_plans.create_index([("user_id", 1), ("plan_id", 1)], unique=True)
    logger.info("FitTrack backend ready.")


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
