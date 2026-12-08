from collections import defaultdict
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
from auth import SECURE_COOKIES, hash_password, verify_password, create_token, decode_token
from models import AuthRequest, FavoriteRequest
from sync import fetch_events
from typing import Optional

app = FastAPI()
registration_attempts = defaultdict(list)
registration_lock = Lock()
registration_window = 60


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    if request.url.path in {"/api/register", "/api/login"}:
        message = "Enter a valid email address and password."
        return JSONResponse(status_code=422, content={"detail": message})
    return await request_validation_exception_handler(request, exc)


def limit_registration(request: Request):
    client = request.client.host if request.client else "unknown"
    with registration_lock:
        now = monotonic()
        for address, attempts in list(registration_attempts.items()):
            if now - attempts[-1] >= registration_window:
                del registration_attempts[address]
        attempts = registration_attempts[client]
        attempts[:] = [attempt for attempt in attempts if now - attempt < registration_window]
        if len(attempts) >= 5:
            raise HTTPException(
                429, "Too many registration attempts. Try again in a minute.",
                headers={"Retry-After": str(registration_window)},
            )
        attempts.append(now)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:5174", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def startup():
    init_db()


@app.post("/api/register", dependencies=[Depends(limit_registration)])
def register(data: AuthRequest, response: Response):
    password = data.password
    if not all((
        8 <= len(password) <= 20,
        any("A" <= char <= "Z" for char in password),
        any("a" <= char <= "z" for char in password),
        any("0" <= char <= "9" for char in password),
        any(category(char)[0] in "PS" for char in password),
    )):
        raise HTTPException(422, "Use 8–20 characters with an uppercase letter, a lowercase letter, a number, and a symbol.")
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

    token = create_token(user_id)
    response.set_cookie("token", token, httponly=True, samesite="lax", secure=SECURE_COOKIES)
    return {"ok": True}


@app.post("/api/login")
def login(data: AuthRequest, response: Response):
    conn = get_db()
    user = conn.execute(
        "SELECT * FROM users WHERE email = ?", (data.email,)
    ).fetchone()
    conn.close()

    if not user or not verify_password(data.password, user["password_hash"]):
        raise HTTPException(401, "Invalid email or password")

    token = create_token(user["id"])
    response.set_cookie("token", token, httponly=True, samesite="lax", secure=SECURE_COOKIES)
    return {"ok": True}


@app.post("/api/logout")
def logout(response: Response):
    response.delete_cookie("token", httponly=True, samesite="lax", secure=SECURE_COOKIES)
    return {"ok": True}


def current_user(token: Optional[str] = Cookie(None)):
    if not token:
        raise HTTPException(401, "Not authenticated")
    user_id = decode_token(token)
    if not user_id:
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
async def sync():
    count = await fetch_events()
    return {"ok": True, "count": count}
