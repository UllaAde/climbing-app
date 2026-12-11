from base64 import b64decode
from binascii import Error
from contextlib import contextmanager
from io import BytesIO
from time import time
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request, Response
from fastapi.responses import JSONResponse
from PIL import Image, ImageOps

from database import get_db
from forum_schema import (
    IMAGE_LIMIT, MAX_RECORD_ID, AcceptedReply, Category, Discipline, Post,
    ReadPosition, Reply, Report, Toggle, Topic, is_moderator,
)

STAMP = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')"
PAGE_SIZE = 25
LIMITS = {"topic": (4, 600), "reply": (12, 60), "report": (5, 600), "action": (60, 60)}
RecordPath = Annotated[int, Path(gt=0, le=MAX_RECORD_ID)]
ReplyCursor = Annotated[int | None, Query(gt=0, le=MAX_RECORD_ID)]


class ForumBodyLimit:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if (scope["type"] != "http" or not scope["path"].startswith("/api/forum/")
                or scope["method"] not in {"POST", "PUT", "DELETE"}):
            await self.app(scope, receive, send)
            return

        chunks = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            body = message.get("body", b"")
            if len(chunks) + len(body) > 512 * 1024:
                await JSONResponse({"detail": "Forum request is too large."}, status_code=413)(scope, receive, send)
                return
            chunks.extend(body)
            if not message.get("more_body"):
                break

        sent = False

        async def replay():
            nonlocal sent
            if sent:
                return await receive()
            sent = True
            return {"type": "http.request", "body": bytes(chunks), "more_body": False}

        await self.app(scope, replay, send)


@contextmanager
def write(conn, user_id, bucket):
    limit, window = LIMITS[bucket]
    with conn:
        conn.execute("BEGIN IMMEDIATE")
        now = int(time())
        conn.execute("DELETE FROM forum_write_log WHERE attempted_at <= ?", (now - 600,))
        attempts = conn.execute(
            """SELECT COUNT(*) FROM forum_write_log
               WHERE user_id = ? AND bucket = ? AND attempted_at > ?""",
            (user_id, bucket, now - window),
        ).fetchone()[0]
        if attempts >= limit:
            raise HTTPException(429, "Too many forum actions. Try again shortly.",
                                headers={"Retry-After": str(window)})
        yield
        conn.execute("INSERT INTO forum_write_log VALUES (?, ?, ?)", (user_id, bucket, now))


def target(conn, topic_id, reply_id=None):
    topic = conn.execute(
        "SELECT id, user_id, revision FROM forum_topics WHERE id = ? AND deleted_at IS NULL", (topic_id,),
    ).fetchone()
    if not topic:
        raise HTTPException(404, "Discussion not found.")
    if reply_id is None:
        return topic
    reply = conn.execute(
        "SELECT id, user_id FROM forum_replies WHERE id = ? AND topic_id = ? AND deleted_at IS NULL",
        (reply_id, topic_id),
    ).fetchone()
    if not reply:
        raise HTTPException(404, "Reply not found in this discussion.")
    return reply


def owner(post, user_id, *, moderate=False):
    if post["user_id"] != user_id and not (moderate and is_moderator(user_id)):
        raise HTTPException(403, "You do not have permission to change this post.")


def reply_destination(request: Request):
    reply_id = request.path_params.get("reply_id")
    if reply_id is not None and not 0 < reply_id <= MAX_RECORD_ID:
        raise HTTPException(404, "Reply not found in this discussion.")
    return reply_id


def sanitize_photo(encoded):
    try:
        original = b64decode(encoded, validate=True)
        if len(original) > IMAGE_LIMIT:
            raise ValueError
        with Image.open(BytesIO(original), formats=["JPEG"]) as image:
            if max(image.size) > 1200:
                raise ValueError
            clean = ImageOps.exif_transpose(image).convert("RGB")
            for quality in (85, 65, 45, 25):
                output = BytesIO()
                clean.save(output, format="JPEG", quality=quality, optimize=True)
                if output.tell() <= IMAGE_LIMIT:
                    return output.getvalue()
    except (Error, OSError, ValueError, Image.DecompressionBombError):
        pass
    raise HTTPException(422, "Choose a valid JPEG photo up to 350 KB and 1200 pixels per side.")


def post_fields(conn, data: Post):
    if data.area_id and not conn.execute("SELECT 1 FROM events WHERE id = ?", (data.area_id,)).fetchone():
        raise HTTPException(422, "Choose an area from the climbing catalog.")
    if data.photo is not None and data.remove_photo:
        raise HTTPException(422, "Choose whether to replace or remove the photo.")
    photo = None if data.photo is None else sanitize_photo(data.photo)
    return data.body, data.area_id, photo


def topic_fields(data):
    return (data.category, data.title, data.discipline, data.grade, data.location,
            data.partner.timeframe if data.partner else None,
            data.partner.status if data.partner else None)


def post_query(reply=False):
    table, votes, key = (
        ("forum_replies", "forum_reply_votes", "reply_id") if reply
        else ("forum_topics", "forum_topic_votes", "topic_id")
    )
    fields = ("p.quote_id, q.body IS NOT NULL AND q.deleted_at IS NULL AS quote_available, "
              "CASE WHEN q.deleted_at IS NULL THEN SUBSTR(q.body, 1, 200) END AS quote_excerpt,") if reply else """
        p.category, p.title, p.discipline, p.grade, p.location, p.partner_timeframe,
        p.partner_status, p.accepted_reply_id, p.revision,
    """
    quote_join = "LEFT JOIN forum_replies q ON q.id = p.quote_id AND q.topic_id = p.topic_id" if reply else ""
    return f"""
        SELECT p.id, p.user_id, p.body, p.created_at, p.edited_at, p.area_id, {fields}
               p.photo IS NOT NULL AS has_photo, e.title AS area_title, e.slug AS area_slug,
               COALESCE(NULLIF(u.display_name, ''), 'Member #' || p.user_id) AS author,
               u.location AS author_location,
               (SELECT COUNT(*) FROM {votes} v WHERE v.{key} = p.id) AS helpful_count,
               EXISTS(SELECT 1 FROM {votes} v WHERE v.{key} = p.id AND v.user_id = :viewer) AS voted
        FROM {table} p
        LEFT JOIN user_profiles u ON u.user_id = p.user_id
        LEFT JOIN events e ON e.id = p.area_id
        {quote_join}
    """


def build_forum_router(current_user):
    router = APIRouter(prefix="/api/forum")

    def member(user_id: int = Depends(current_user)):
        conn = get_db(check_same_thread=False)
        try:
            yield conn, user_id
        finally:
            conn.close()

    @router.get("/topics")
    def topics(
        q: Annotated[str, Query(max_length=100)] = "",
        category: Category | None = None,
        discipline: Discipline | None = None,
        grade: Annotated[str, Query(max_length=80)] = "",
        location: Annotated[str, Query(max_length=80)] = "",
        sort: Literal["activity", "newest", "top", "unanswered"] = "activity",
        saved: bool = False,
        before: Annotated[int, Query(ge=0, le=1_000_000)] = 0,
        session=Depends(member),
    ):
        conn, user_id = session
        order = {
            "activity": "activity DESC, id DESC",
            "newest": "created_at DESC, id DESC",
            "top": "helpful_count DESC, activity DESC, id DESC",
            "unanswered": "created_at DESC, id DESC",
        }[sort]
        rows = conn.execute(f"""
            WITH discussions AS (
                SELECT t.id, t.title, t.category, t.discipline, t.grade, t.location,
                       t.partner_status, t.created_at, t.accepted_reply_id,
                       COALESCE(s.bookmarked, 0) AS bookmarked,
                       t.user_id, COALESCE(NULLIF(u.display_name, ''), 'Member #' || t.user_id) AS author,
                       t.revision > COALESCE(s.seen_revision, -1) AS unread,
                       s.seen_revision >= 0 AND t.revision > s.seen_revision AS new_replies,
                       COALESCE((SELECT MAX(r.created_at) FROM forum_replies r
                                 WHERE r.topic_id = t.id AND r.deleted_at IS NULL), t.created_at) AS activity,
                       (SELECT COUNT(*) FROM forum_replies r WHERE r.topic_id = t.id
                        AND r.deleted_at IS NULL) AS reply_count,
                       (SELECT COUNT(*) FROM forum_topic_votes v WHERE v.topic_id = t.id) +
                       (SELECT COUNT(*) FROM forum_reply_votes v JOIN forum_replies r ON r.id = v.reply_id
                        WHERE r.topic_id = t.id AND r.deleted_at IS NULL) AS helpful_count
                FROM forum_topics t
                LEFT JOIN forum_member_topics s ON s.topic_id = t.id AND s.user_id = :viewer
                LEFT JOIN user_profiles u ON u.user_id = t.user_id
                LEFT JOIN events e ON e.id = t.area_id
                WHERE t.deleted_at IS NULL
                  AND (:category IS NULL OR t.category = :category)
                  AND (:discipline IS NULL OR t.discipline = :discipline)
                  AND (:grade = '' OR INSTR(LOWER(COALESCE(t.grade, '')), LOWER(:grade)) > 0)
                  AND (:location = '' OR INSTR(LOWER(COALESCE(t.location, '') || ' ' ||
                      COALESCE(e.title, '')), LOWER(:location)) > 0)
                  AND (:q = '' OR INSTR(LOWER(t.title || ' ' || t.body), LOWER(:q)) > 0
                       OR EXISTS(SELECT 1 FROM forum_replies r WHERE r.topic_id = t.id
                           AND r.deleted_at IS NULL AND INSTR(LOWER(r.body), LOWER(:q)) > 0))
            )
            SELECT * FROM discussions
            WHERE (NOT :saved OR bookmarked) AND (NOT :unanswered OR reply_count = 0)
            ORDER BY {order} LIMIT :limit OFFSET :offset
        """, {"viewer": user_id, "category": category, "discipline": discipline, "grade": grade.strip(),
              "location": location.strip(), "q": q.strip(), "saved": saved, "unanswered": sort == "unanswered",
              "limit": PAGE_SIZE + 1, "offset": before}).fetchall()
        return {"topics": [dict(row) for row in rows[:PAGE_SIZE]], "has_more": len(rows) > PAGE_SIZE,
                "moderator": is_moderator(user_id)}

    @router.post("/topics", status_code=201)
    def create_topic(data: Topic, session=Depends(member)):
        conn, user_id = session
        with write(conn, user_id, "topic"):
            fields = post_fields(conn, data)
            cursor = conn.execute("""
                INSERT INTO forum_topics (user_id, category, title, discipline, grade, location,
                    partner_timeframe, partner_status, body, area_id, photo)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (user_id, *topic_fields(data), *fields))
            topic_id = cursor.lastrowid
            conn.execute("INSERT INTO forum_member_topics VALUES (?, ?, 0, 0)", (user_id, topic_id))
        return {"id": topic_id}

    @router.get("/topics/{topic_id}")
    def detail(topic_id: RecordPath, older_than: ReplyCursor = None,
               focus_reply: ReplyCursor = None, session=Depends(member)):
        conn, user_id = session
        with conn:
            conn.execute("BEGIN")
            args = {"topic": topic_id, "viewer": user_id, "older": older_than, "limit": PAGE_SIZE + 1}
            topic = conn.execute(post_query() + "WHERE p.id = :topic AND p.deleted_at IS NULL", args).fetchone()
            if not topic:
                raise HTTPException(404, "Discussion not found.")
            replies = conn.execute(post_query(reply=True) + """
                WHERE p.topic_id = :topic AND p.deleted_at IS NULL AND (:older IS NULL OR p.id < :older)
                ORDER BY p.id DESC LIMIT :limit
            """, args).fetchall()
            state = conn.execute(
                "SELECT bookmarked, seen_revision FROM forum_member_topics WHERE user_id = ? AND topic_id = ?",
                (user_id, topic_id),
            ).fetchone()
            count = conn.execute(
                "SELECT COUNT(*) FROM forum_replies WHERE topic_id = ? AND deleted_at IS NULL", (topic_id,),
            ).fetchone()[0]
            featured = []
            if older_than is None and (topic["accepted_reply_id"] or focus_reply):
                featured = conn.execute(post_query(reply=True) + """
                    WHERE p.id IN (:accepted, :focus) AND p.topic_id = :topic AND p.deleted_at IS NULL
                """, {**args, "accepted": topic["accepted_reply_id"], "focus": focus_reply}).fetchall()
        return {**dict(topic), "replies": [dict(row) for row in replies[:PAGE_SIZE]], "reply_count": count,
                "featured_replies": [dict(row) for row in featured],
                "has_more": len(replies) > PAGE_SIZE, "bookmarked": bool(state and state["bookmarked"]),
                "unread": not state or state["seen_revision"] < topic["revision"], "moderator": is_moderator(user_id)}

    @router.post("/topics/{topic_id}/replies", status_code=201)
    def create_reply(topic_id: RecordPath, data: Reply, session=Depends(member)):
        conn, user_id = session
        with write(conn, user_id, "reply"):
            target(conn, topic_id)
            if data.quote_id:
                target(conn, topic_id, data.quote_id)
            cursor = conn.execute("""
                INSERT INTO forum_replies (topic_id, user_id, quote_id, body, area_id, photo)
                VALUES (?, ?, ?, ?, ?, ?)
            """, (topic_id, user_id, data.quote_id, *post_fields(conn, data)))
            conn.execute("UPDATE forum_topics SET revision = revision + 1 WHERE id = ?", (topic_id,))
            reply = conn.execute(post_query(reply=True) + "WHERE p.id = :id",
                                 {"viewer": user_id, "id": cursor.lastrowid}).fetchone()
            revision = conn.execute("SELECT revision FROM forum_topics WHERE id = ?", (topic_id,)).fetchone()[0]
        return {**dict(reply), "revision": revision}

    @router.put("/topics/{topic_id}")
    def edit_topic(topic_id: RecordPath, data: Topic, session=Depends(member)):
        conn, user_id = session
        with write(conn, user_id, "action"):
            owner(target(conn, topic_id), user_id)
            body, area, photo = post_fields(conn, data)
            conn.execute(f"""
                UPDATE forum_topics SET category = ?, title = ?, discipline = ?, grade = ?, location = ?,
                    partner_timeframe = ?, partner_status = ?, body = ?, area_id = ?,
                    photo = CASE WHEN ? THEN NULL ELSE COALESCE(?, photo) END, edited_at = {STAMP}
                WHERE id = ?
            """, (*topic_fields(data), body, area, data.remove_photo, photo, topic_id))
            post = conn.execute(post_query() + "WHERE p.id = :id", {"viewer": user_id, "id": topic_id}).fetchone()
        return dict(post)

    @router.put("/topics/{topic_id}/replies/{reply_id}")
    def edit_reply(topic_id: RecordPath, reply_id: RecordPath, data: Post, session=Depends(member)):
        conn, user_id = session
        with write(conn, user_id, "action"):
            owner(target(conn, topic_id, reply_id), user_id)
            body, area, photo = post_fields(conn, data)
            conn.execute(f"""
                UPDATE forum_replies SET body = ?, area_id = ?,
                    photo = CASE WHEN ? THEN NULL ELSE COALESCE(?, photo) END, edited_at = {STAMP}
                WHERE id = ?
            """, (body, area, data.remove_photo, photo, reply_id))
            post = conn.execute(post_query(reply=True) + "WHERE p.id = :id", {"viewer": user_id, "id": reply_id}).fetchone()
        return dict(post)

    @router.delete("/topics/{topic_id}")
    @router.delete("/topics/{topic_id}/replies/{reply_id:int}")
    def delete_post(topic_id: RecordPath, reply_id=Depends(reply_destination), session=Depends(member)):
        conn, user_id = session
        with write(conn, user_id, "action"):
            owner(target(conn, topic_id, reply_id), user_id, moderate=True)
            table, post_id = ("forum_topics", topic_id) if reply_id is None else ("forum_replies", reply_id)
            conn.execute(f"UPDATE {table} SET deleted_at = {STAMP}, photo = NULL WHERE id = ?", (post_id,))
            if reply_id is not None:
                conn.execute("UPDATE forum_topics SET accepted_reply_id = NULL WHERE id = ? AND accepted_reply_id = ?",
                             (topic_id, reply_id))
        return {"ok": True}

    @router.put("/topics/{topic_id}/helpful")
    @router.put("/topics/{topic_id}/replies/{reply_id:int}/helpful")
    def helpful(topic_id: RecordPath, data: Toggle, reply_id=Depends(reply_destination), session=Depends(member)):
        conn, user_id = session
        with write(conn, user_id, "action"):
            post = target(conn, topic_id, reply_id)
            if post["user_id"] == user_id:
                raise HTTPException(403, "You cannot vote on your own post.")
            table, column = ("forum_topic_votes", "topic_id") if reply_id is None else ("forum_reply_votes", "reply_id")
            if data.enabled:
                conn.execute(f"INSERT OR IGNORE INTO {table} VALUES (?, ?)", (post["id"], user_id))
            else:
                conn.execute(f"DELETE FROM {table} WHERE {column} = ? AND user_id = ?", (post["id"], user_id))
            count = conn.execute(f"SELECT COUNT(*) FROM {table} WHERE {column} = ?", (post["id"],)).fetchone()[0]
        return {"voted": data.enabled, "helpful_count": count}

    @router.put("/topics/{topic_id}/accepted")
    def accept(topic_id: RecordPath, data: AcceptedReply, session=Depends(member)):
        conn, user_id = session
        with write(conn, user_id, "action"):
            owner(target(conn, topic_id), user_id, moderate=True)
            if data.reply_id is not None:
                target(conn, topic_id, data.reply_id)
            conn.execute("UPDATE forum_topics SET accepted_reply_id = ? WHERE id = ?", (data.reply_id, topic_id))
        return {"accepted_reply_id": data.reply_id}

    @router.put("/topics/{topic_id}/bookmark")
    def bookmark(topic_id: RecordPath, data: Toggle, session=Depends(member)):
        conn, user_id = session
        with write(conn, user_id, "action"):
            target(conn, topic_id)
            conn.execute("""
                INSERT INTO forum_member_topics (user_id, topic_id, bookmarked) VALUES (?, ?, ?)
                ON CONFLICT (user_id, topic_id) DO UPDATE SET bookmarked = excluded.bookmarked
            """, (user_id, topic_id, data.enabled))
        return {"bookmarked": data.enabled}

    @router.put("/topics/{topic_id}/read")
    def mark_read(topic_id: RecordPath, data: ReadPosition, session=Depends(member)):
        conn, user_id = session
        with conn:
            conn.execute("BEGIN IMMEDIATE")
            revision = min(data.revision, target(conn, topic_id)["revision"])
            conn.execute("""
                INSERT INTO forum_member_topics (user_id, topic_id, seen_revision) VALUES (?, ?, ?)
                ON CONFLICT (user_id, topic_id) DO UPDATE SET seen_revision = MAX(seen_revision, excluded.seen_revision)
            """, (user_id, topic_id, revision))
        return {"ok": True}

    @router.get("/topics/{topic_id}/photo")
    @router.get("/topics/{topic_id}/replies/{reply_id:int}/photo")
    def photo(topic_id: RecordPath, reply_id=Depends(reply_destination), session=Depends(member)):
        conn, _ = session
        with conn:
            conn.execute("BEGIN")
            post = target(conn, topic_id, reply_id)
            table = "forum_topics" if reply_id is None else "forum_replies"
            row = conn.execute(f"SELECT photo FROM {table} WHERE id = ?", (post["id"],)).fetchone()
        if not row["photo"]:
            raise HTTPException(404, "Photo not found.")
        return Response(row["photo"], media_type="image/jpeg")

    @router.post("/topics/{topic_id}/reports", status_code=201)
    @router.post("/topics/{topic_id}/replies/{reply_id:int}/reports", status_code=201)
    def report(topic_id: RecordPath, data: Report, reply_id=Depends(reply_destination), session=Depends(member)):
        conn, user_id = session
        with write(conn, user_id, "report"):
            post = target(conn, topic_id, reply_id)
            if post["user_id"] == user_id:
                raise HTTPException(403, "You cannot report your own post.")
            conn.execute("INSERT OR IGNORE INTO forum_reports (topic_id, reply_id, user_id, reason) VALUES (?, ?, ?, ?)",
                         (topic_id, reply_id, user_id, data.reason))
        return {"ok": True}

    @router.get("/reports")
    def reports(session=Depends(member)):
        conn, user_id = session
        if not is_moderator(user_id):
            raise HTTPException(403, "Moderator access is required.")
        rows = conn.execute("""
            SELECT f.id, f.topic_id, f.reply_id, f.reason, f.created_at, t.title,
                   t.deleted_at IS NOT NULL OR COALESCE(r.deleted_at IS NOT NULL, 0) AS removed
            FROM forum_reports f JOIN forum_topics t ON t.id = f.topic_id
            LEFT JOIN forum_replies r ON r.id = f.reply_id
            WHERE f.resolved_at IS NULL ORDER BY f.id LIMIT 50
        """).fetchall()
        return [dict(row) for row in rows]

    @router.put("/reports/{report_id}/resolve")
    def resolve(report_id: RecordPath, session=Depends(member)):
        conn, user_id = session
        if not is_moderator(user_id):
            raise HTTPException(403, "Moderator access is required.")
        with write(conn, user_id, "action"):
            updated = conn.execute(f"""
                UPDATE forum_reports SET resolved_at = {STAMP}, resolved_by = ?
                WHERE id = ? AND resolved_at IS NULL
            """, (user_id, report_id))
            if not updated.rowcount:
                raise HTTPException(404, "Open report not found.")
        return {"ok": True}

    return router
