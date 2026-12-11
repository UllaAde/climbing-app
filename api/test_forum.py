import os
import sqlite3
import unittest
from base64 import b64encode
from contextlib import ExitStack, closing
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

from database import get_db, init_db
from main import app, auth_attempts

TOPICS = "/api/forum/topics"


class ForumIntegrationTest(unittest.TestCase):
    def setUp(self):
        resources = self.enterContext(ExitStack())
        auth_attempts.clear()
        directory = resources.enter_context(TemporaryDirectory())
        path = Path(directory) / "forum.db"
        resources.enter_context(patch.dict(os.environ, {"CLIMBING_DB_PATH": str(path), "FORUM_MODERATOR_IDS": "3"}))
        with closing(sqlite3.connect(path)) as conn:
            conn.executescript("""
                CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL);
                CREATE TABLE forum_topics (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
                    category TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));
                CREATE TABLE forum_replies (id INTEGER PRIMARY KEY, topic_id INTEGER NOT NULL REFERENCES forum_topics(id),
                    user_id INTEGER NOT NULL REFERENCES users(id), body TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));
                INSERT INTO users (email, password_hash) VALUES ('legacy@example.com', 'legacy-hash');
                INSERT INTO forum_topics (id, user_id, category, title, body)
                    VALUES (8, 1, 'Equipment', 'Legacy gear', 'Original content');
                INSERT INTO forum_replies (id, topic_id, user_id, body) VALUES (9, 8, 1, 'Original reply');
            """)
        self.author = resources.enter_context(TestClient(app))
        self.member = resources.enter_context(TestClient(app))
        for client, name in ((self.author, "author"), (self.member, "member")):
            response = client.post("/api/register", json={"email": name + "@example.com", "password": "Climb!123"})
            self.assertEqual(response.status_code, 200, response.text)

    def assert_status(self, response, status):
        self.assertEqual(response.status_code, status, response.text)
        return response.json()

    def test_migration_and_partner_workflow(self):
        init_db()
        legacy = self.assert_status(self.author.get(f"{TOPICS}/8"), 200)
        self.assertEqual(legacy["category"], "Gear & Shoes")
        self.assertEqual(legacy["body"], "Original content")
        self.assertEqual(legacy["replies"][0]["id"], 9)
        with closing(get_db()) as conn, conn:
            self.assertEqual(conn.execute("SELECT password_hash FROM users WHERE id = 1").fetchone()[0], "legacy-hash")
            area_id = conn.execute("INSERT INTO events (slug, title) VALUES ('test-crag', 'Test Crag')").lastrowid

        payload = {"title": "Saturday belay", "body": "**Hello**", "category": "Partner Finder",
                   "discipline": "Sport", "grade": "5.9–5.11", "location": "Test Crag",
                   "partner": {"timeframe": "Saturday morning"}, "area_id": area_id}
        self.assert_status(self.author.post(TOPICS, json={**payload, "partner": None}), 422)
        created = self.assert_status(self.author.post(TOPICS, json=payload), 201)
        path = f"{TOPICS}/{created['id']}"
        self.assert_status(self.member.put(path, json=payload), 403)
        self.assert_status(self.member.put(path + "/bookmark", json={"enabled": True}), 200)
        filtered = self.assert_status(self.member.get(TOPICS, params={
            "q": "belay", "category": "Partner Finder", "discipline": "Sport", "grade": "5.9",
            "location": "Crag", "sort": "unanswered", "saved": True,
        }), 200)["topics"]
        self.assertEqual([topic["id"] for topic in filtered], [created["id"]])
        self.assertEqual(filtered[0]["unread"], 1)
        detail = self.assert_status(self.member.get(path), 200)
        self.assertEqual(detail["area_slug"], "test-crag")
        self.assert_status(self.member.put(path + "/read", json={"revision": detail["revision"]}), 200)

        reply = self.assert_status(self.author.post(path + "/replies", json={"body": "Bring a rope"}), 201)
        reply_path = path + f"/replies/{reply['id']}"
        self.assertEqual(self.assert_status(self.member.get(TOPICS, params={"saved": True}), 200)["topics"][0]["new_replies"], 1)
        self.assert_status(self.member.post(path + "/replies", json={"body": "Wrong topic", "quote_id": 9}), 404)
        quote = self.assert_status(self.member.post(path + "/replies", json={"body": "Thanks", "quote_id": reply["id"]}), 201)
        self.assertEqual(quote["quote_excerpt"], "Bring a rope")
        for _ in range(2):
            helpful = self.assert_status(self.member.put(reply_path + "/helpful", json={"enabled": True}), 200)
            self.assertEqual(helpful["helpful_count"], 1)
        self.assert_status(self.author.put(reply_path + "/helpful", json={"enabled": True}), 403)
        self.assert_status(self.author.put(path + "/accepted", json={"reply_id": 9}), 404)
        self.assert_status(self.author.put(path + "/accepted", json={"reply_id": reply["id"]}), 200)

        self.assert_status(self.author.put(path + "/replies/" + str(quote["id"]), json={"body": "Other member"}), 403)
        updated = self.assert_status(self.author.put(reply_path, json={"body": "Bring a 60 m rope"}), 200)
        self.assertIsNotNone(updated["edited_at"])
        self.assert_status(self.member.post(reply_path + "/reports", json={"reason": "Duplicate advice"}), 201)
        self.assert_status(self.author.get("/api/forum/reports"), 403)
        reports = self.assert_status(self.member.get("/api/forum/reports"), 200)
        self.assertEqual(reports[0]["reply_id"], reply["id"])
        self.assert_status(self.member.delete(reply_path), 200)
        self.assert_status(self.member.put(f"/api/forum/reports/{reports[0]['id']}/resolve"), 200)
        detail = self.assert_status(self.author.get(path), 200)
        self.assertIsNone(detail["accepted_reply_id"])
        self.assertIsNone(detail["replies"][0]["quote_excerpt"])
        self.assert_status(self.author.put(path, json={**payload, "partner": {
            "timeframe": "Saturday morning", "status": "Partner Found",
        }}), 200)
        self.assert_status(self.author.delete(path), 200)
        self.assert_status(self.member.get(path), 404)

    def test_request_limits_and_authorization(self):
        self.assert_status(TestClient(app).get(TOPICS), 401)
        self.assert_status(self.author.post(TOPICS, content=b"x" * (512 * 1024 + 1)), 413)
        self.assert_status(self.author.post(TOPICS, headers={"Origin": "https://example.com"}, json={}), 403)
        for index in range(4):
            self.assert_status(self.author.post(TOPICS, json={
                "title": f"Area {index}", "body": "Beta", "category": "General",
            }), 201)
        self.assert_status(self.author.post(TOPICS, json={"title": "Limit", "body": "Beta", "category": "General"}), 429)

    def test_photo_attachment_and_removal(self):
        path = f"{TOPICS}/8"
        self.assert_status(self.member.post(path + "/replies", json={"body": "Photo", "photo": "invalid"}), 422)
        photo_data = BytesIO()
        Image.new("RGB", (10, 10), "green").save(photo_data, format="JPEG")
        encoded = b64encode(photo_data.getvalue()).decode("ascii")
        reply = self.assert_status(self.member.post(path + "/replies", json={"body": "Photo", "photo": encoded}), 201)
        reply_path = path + f"/replies/{reply['id']}"
        photo = self.author.get(reply_path + "/photo")
        self.assertEqual(photo.headers["content-type"], "image/jpeg")
        self.assertEqual(photo.headers["cache-control"], "no-store")
        self.assert_status(self.member.put(reply_path, json={"body": "Removed photo", "remove_photo": True}), 200)
        self.assert_status(self.author.get(reply_path + "/photo"), 404)


if __name__ == "__main__":
    unittest.main()
