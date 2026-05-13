# FitTrack — PRD

## Overview
Expo React Native mobile app that helps users calculate BMI, BMR, TDEE & daily calorie targets, then generates a personalized AI gym workout plan they can tweak.

## Auth
- Email/password (JWT, bcrypt)
- Emergent-managed Google OAuth (session_token)
- Both flows coexist; backend resolves either via `Authorization: Bearer <token>`.

## Core Features
1. **Auth** — login / signup / Google / logout / persistent session (SecureStore + localStorage on web).
2. **Calculator** — Mifflin-St Jeor BMR, activity-multiplier TDEE, BMI + category, daily target for lose / maintain / gain or a custom calorie value. Profile is persisted.
3. **Dashboard** — Hero target calories, BMI/BMR/TDEE/goal cards, CTA to workout plan.
4. **Workouts** — AI plan generator (Claude Sonnet 4.5 via emergentintegrations). User selects goal, experience, equipment, days/week. Fallback rule-based plan if AI fails. Editable: rename, change sets/reps/rest, add/delete exercises. Save plan as active.
5. **Profile** — Identity card, logout.

## Tech
- Frontend: Expo SDK 54, expo-router, react-native, lucide-react-native, expo-secure-store, axios, expo-linear-gradient
- Backend: FastAPI, motor (MongoDB), bcrypt, PyJWT, httpx, emergentintegrations

## Data Models (MongoDB)
- `users` { user_id, email (unique), name, password_hash?, auth_provider, picture?, active_plan_id? }
- `user_sessions` { session_token (unique), user_id, expires_at (TTL), created_at }
- `profiles` { user_id (unique), age, gender, height_cm, weight_kg, activity_level, goal, custom_calories?, metrics }
- `workout_plans` { user_id+plan_id (unique), title, goal, experience, equipment, days[] }

## API
- POST /api/auth/register, /api/auth/login, /api/auth/google/session, /api/auth/logout
- GET  /api/auth/me
- POST /api/profile, GET /api/profile, POST /api/metrics/preview
- POST /api/workout/generate, POST /api/workout/save, GET /api/workout/active, GET /api/workout/list

## Smart Business Enhancement
Persist generated plans per user so subsequent app opens land users straight into their adaptive plan — driving day-2 retention, the single biggest churn point for fitness apps.
