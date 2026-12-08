from fastapi import FastAPI, HTTPException, Depends, Cookie, Response
from fastapi.middleware.cors import CORSMiddleware
from database import get_db, init_db
from auth import hash_password, verify_password, create_token, decode_token
from models import AuthRequest, FavoriteRequest
from sync import fetch_events
from typing import Optional

app = FastAPI()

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


@app.post("/api/register")
def register(data: AuthRequest, response: Response):
    conn = get_db()
    try:
        cur = conn.execute(
            "INSERT INTO users (email, password_hash) VALUES (?, ?)",
            (data.email, hash_password(data.password))
        )
        conn.commit()
        user_id = cur.lastrowid
    except:
        raise HTTPException(400, "Email already taken")
    finally:
        conn.close()

    token = create_token(user_id)
    response.set_cookie("token", token, httponly=True, samesite="lax")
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
    response.set_cookie("token", token, httponly=True, samesite="lax")
    return {"ok": True}


@app.post("/api/logout")
def logout(response: Response):
    response.delete_cookie("token")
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