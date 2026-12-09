from collections import defaultdict
from os import getenv
from secrets import compare_digest
from sqlite3 import IntegrityError
from threading import Lock
from time import monotonic
from unicodedata import category

from fastapi import FastAPI, HTTPException, Depends, Cookie, Request, Response
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from database import get_db, init_db
from auth import SECURE_COOKIES, hash_password, verify_password, create_token, decode_token, matches_password
from models import AuthRequest, FavoriteRequest, ForumReplyRequest, ForumTopicRequest, PasswordChangeRequest, ProfileRequest
from sync import fetch_events
from typing import Optional

app = FastAPI()
auth_attempts = defaultdict(list)
auth_lock = Lock()
auth_window = 60
auth_limits = {"/api/register": 5, "/api/login": 10, "/api/me/password": 5}
default_origins = "" if SECURE_COOKIES else "http://localhost:5173,http://localhost:5174,http://localhost:3000"
trusted_origins = [origin.strip() for origin in getenv("TRUSTED_ORIGINS", default_origins).split(",") if origin.strip()]
sync_secret = getenv("SYNC_SECRET", "")
if SECURE_COOKIES and not trusted_origins:
    raise RuntimeError("Set TRUSTED_ORIGINS to your public HTTPS website origins.")


@app.middleware("http")
async def protect_api(request: Request, call_next):
    origin = request.headers.get("origin")
    if request.method not in {"GET", "HEAD", "OPTIONS"} and (
        (origin is not None and origin not in trusted_origins)
        or (origin is None and request.headers.get("sec-fetch-site") == "cross-site")
    ):
        response = JSONResponse(status_code=403, content={"detail": "Request origin is not allowed."})
    else:
        response = await call_next(request)
    if request.url.path in {"/api/register", "/api/login", "/api/logout", "/api/favorites"} or request.url.path.startswith(
        ("/api/me", "/api/forum/", "/api/favorites/")
    ):
        response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    if request.url.path == "/api/me/password":
        return JSONResponse(status_code=422, content={"detail": "Check the current and new password fields."})
    if request.url.path in {"/api/register", "/api/login"}:
        message = "Enter a valid email address and password."
        return JSONResponse(status_code=422, content={"detail": message})
    return await request_validation_exception_handler(request, exc)


def limit_auth_attempts(request: Request):
    client = request.client.host if request.client else "unknown"
    path = request.scope["route"].path
    with auth_lock:
        now = monotonic()
        for key, attempts in list(auth_attempts.items()):
            if now - attempts[-1] >= auth_window:
                del auth_attempts[key]
        attempts = auth_attempts[path, client]
        attempts[:] = [attempt for attempt in attempts if now - attempt < auth_window]
        if len(attempts) >= auth_limits[path]:
            raise HTTPException(
                429, "Too many attempts. Try again in a minute.",
                headers={"Retry-After": str(auth_window)},
            )
        attempts.append(now)

app.add_middleware(
    CORSMiddleware,
    allow_origins=trusted_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def startup():
    init_db()


def validate_new_password(password: str):
    if not all((
        8 <= len(password) <= 20,
        any("A" <= char <= "Z" for char in password),
        any("a" <= char <= "z" for char in password),
        any("0" <= char <= "9" for char in password),
        any(category(char)[0] in "PS" for char in password),
    )):
        raise HTTPException(422, "Use 8–20 characters with an uppercase letter, a lowercase letter, a number, and a symbol.")


def set_session_cookie(response: Response, user_id: int, password_hash: str):
    token = create_token(user_id, password_hash)
    response.set_cookie("token", token, httponly=True, samesite="lax", secure=SECURE_COOKIES)


@app.post("/api/register", dependencies=[Depends(limit_auth_attempts)])
def register(data: AuthRequest, response: Response):
    validate_new_password(data.password)
    password_hash = hash_password(data.password)
    conn = get_db()
    try:
        cur = conn.execute(
            "INSERT INTO users (email, password_hash) VALUES (?, ?)",
            (data.email, password_hash)
        )
        conn.commit()
        user_id = cur.lastrowid
    except IntegrityError:
        raise HTTPException(409, "Could not create an account with that email address.")
    finally:
        conn.close()

    set_session_cookie(response, user_id, password_hash)
    return {"ok": True}


@app.post("/api/login", dependencies=[Depends(limit_auth_attempts)])
def login(data: AuthRequest, response: Response):
    conn = get_db()
    user = conn.execute(
        "SELECT * FROM users WHERE email = ?", (data.email,)
    ).fetchone()
    conn.close()

    if not user or not verify_password(data.password, user["password_hash"]):
        raise HTTPException(401, "Invalid email or password")

    set_session_cookie(response, user["id"], user["password_hash"])
    return {"ok": True}


@app.post("/api/logout")
def logout(response: Response):
    response.delete_cookie("token", httponly=True, samesite="lax", secure=SECURE_COOKIES)
    return {"ok": True}


def current_user(token: Optional[str] = Cookie(None)):
    if not token:
        raise HTTPException(401, "Not authenticated")
    session = decode_token(token)
    if not session:
        raise HTTPException(401, "Invalid token")
    user_id, binding = session
    conn = get_db()
    try:
        account = conn.execute("SELECT password_hash FROM users WHERE id = ?", (user_id,)).fetchone()
    finally:
        conn.close()
    if not account or not matches_password(binding, account["password_hash"]):
        raise HTTPException(401, "Invalid token")
    return user_id


@app.get("/api/me")
def me(user_id: int = Depends(current_user)):
    conn = get_db()
    user = conn.execute(
        "SELECT id, email FROM users WHERE id = ?", (user_id,)
    ).fetchone()
    conn.close()
    return dict(user)


@app.get("/api/me/profile")
def get_profile(response: Response, user_id: int = Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    conn = get_db()
    try:
        profile = conn.execute("""
            SELECT display_name, location, bio, avatar FROM user_profiles WHERE user_id = ?
        """, (user_id,)).fetchone()
        return dict(profile) if profile else ProfileRequest().model_dump()
    finally:
        conn.close()


@app.put("/api/me/profile")
def update_profile(data: ProfileRequest, user_id: int = Depends(current_user)):
    conn = get_db()
    try:
        with conn:
            if not conn.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone():
                raise HTTPException(401, "Please log in again.")
            conn.execute("""
                INSERT INTO user_profiles (user_id, display_name, location, bio, avatar)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(user_id) DO UPDATE SET
                    display_name = excluded.display_name,
                    location = excluded.location,
                    bio = excluded.bio,
                    avatar = excluded.avatar
            """, (user_id, data.display_name, data.location, data.bio, data.avatar))
        return data.model_dump()
    finally:
        conn.close()


@app.put("/api/me/password", dependencies=[Depends(limit_auth_attempts)])
def change_password(data: PasswordChangeRequest, response: Response, user_id: int = Depends(current_user)):
    validate_new_password(data.new_password)
    if data.current_password == data.new_password:
        raise HTTPException(422, "Choose a password different from your current password.")
    conn = get_db()
    try:
        account = conn.execute("SELECT password_hash FROM users WHERE id = ?", (user_id,)).fetchone()
        if not account or not verify_password(data.current_password, account["password_hash"]):
            raise HTTPException(400, "Current password is incorrect.")
        new_hash = hash_password(data.new_password)
        with conn:
            updated = conn.execute("""
                UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ?
            """, (new_hash, user_id, account["password_hash"]))
            if updated.rowcount != 1:
                raise HTTPException(409, "Your password changed. Try again with your current password.")
        set_session_cookie(response, user_id, new_hash)
        return {"ok": True}
    finally:
        conn.close()


@app.get("/api/events")
def get_events():
    conn = get_db()
    rows = conn.execute("SELECT * FROM events ORDER BY title ASC").fetchall()
    conn.close()
    return [dict(r) for r in rows]


@app.get("/api/events/{slug}")
def get_event(slug: str):
    conn = get_db()
    row = conn.execute(
        "SELECT * FROM events WHERE slug = ?", (slug,)
    ).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "Not found")
    return dict(row)


@app.get("/api/favorites")
def get_favorites(user_id: int = Depends(current_user)):
    conn = get_db()
    rows = conn.execute("""
        SELECT e.* FROM events e
        JOIN favorites f ON f.event_id = e.id
        WHERE f.user_id = ?
    """, (user_id,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]


@app.post("/api/favorites")
def add_favorite(data: FavoriteRequest, user_id: int = Depends(current_user)):
    conn = get_db()
    conn.execute(
        "INSERT OR IGNORE INTO favorites (user_id, event_id) VALUES (?, ?)",
        (user_id, data.event_id)
    )
    conn.commit()
    conn.close()
    return {"ok": True}


@app.delete("/api/favorites/{event_id}")
def remove_favorite(event_id: int, user_id: int = Depends(current_user)):
    conn = get_db()
    conn.execute(
        "DELETE FROM favorites WHERE user_id = ? AND event_id = ?",
        (user_id, event_id)
    )
    conn.commit()
    conn.close()
    return {"ok": True}


@app.post("/api/sync")
async def sync(request: Request):
    if len(sync_secret) < 32:
        raise HTTPException(404, "Not found")
    authorization = request.headers.get("authorization", "")
    if not compare_digest(authorization.encode(), f"Bearer {sync_secret}".encode()):
        raise HTTPException(401, "Invalid sync credentials", headers={"WWW-Authenticate": "Bearer"})
    count = await fetch_events()
    return {"ok": True, "count": count}


def forum_member(response: Response, user_id: int = Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    conn = get_db(check_same_thread=False)
    try:
        if not conn.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone():
            raise HTTPException(401, "Please log in again.")
        yield conn, user_id
    finally:
        conn.close()


@app.get("/api/forum/topics")
def forum_topics(member=Depends(forum_member)):
    conn, _ = member
    rows = conn.execute("""
        SELECT t.id, t.title, t.category, t.user_id, t.created_at,
               COUNT(r.id) AS reply_count
        FROM forum_topics t
        LEFT JOIN forum_replies r ON r.topic_id = t.id
        GROUP BY t.id
        ORDER BY COALESCE(MAX(r.created_at), t.created_at) DESC, t.id DESC
    """).fetchall()
    return [dict(row) for row in rows]


@app.post("/api/forum/topics", status_code=201)
def create_forum_topic(data: ForumTopicRequest, member=Depends(forum_member)):
    conn, user_id = member
    with conn:
        topic = conn.execute("""
            INSERT INTO forum_topics (user_id, category, title, body)
            VALUES (?, ?, ?, ?)
        """, (user_id, data.category, data.title, data.body))
    return {"id": topic.lastrowid}


@app.get("/api/forum/topics/{topic_id}")
def forum_topic(topic_id: int, member=Depends(forum_member)):
    conn, _ = member
    topic = conn.execute("SELECT * FROM forum_topics WHERE id = ?", (topic_id,)).fetchone()
    if not topic:
        raise HTTPException(404, "Discussion not found.")
    replies = conn.execute("""
        SELECT id, user_id, body, created_at FROM forum_replies
        WHERE topic_id = ? ORDER BY id
    """, (topic_id,)).fetchall()
    return {**dict(topic), "replies": [dict(reply) for reply in replies]}


@app.post("/api/forum/topics/{topic_id}/replies", status_code=201)
def create_forum_reply(topic_id: int, data: ForumReplyRequest, member=Depends(forum_member)):
    conn, user_id = member
    with conn:
        if not conn.execute("SELECT id FROM forum_topics WHERE id = ?", (topic_id,)).fetchone():
            raise HTTPException(404, "Discussion not found.")
        reply = conn.execute("""
            INSERT INTO forum_replies (topic_id, user_id, body)
            VALUES (?, ?, ?) RETURNING id, user_id, body, created_at
        """, (topic_id, user_id, data.body)).fetchone()
    return dict(reply)
