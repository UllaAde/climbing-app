"""Add forum features without rebuilding the existing forum tables."""

POST_COLUMNS = {
    "edited_at": "TEXT",
    "deleted_at": "TEXT",
    "area_id": "INTEGER REFERENCES events(id) ON DELETE SET NULL",
    "photo": "BLOB",
}

TOPIC_COLUMNS = {
    **POST_COLUMNS,
    "discipline": "TEXT",
    "grade": "TEXT",
    "location": "TEXT",
    "partner_timeframe": "TEXT",
    "partner_status": "TEXT",
    "accepted_reply_id": "INTEGER REFERENCES forum_replies(id)",
    "revision": "INTEGER NOT NULL DEFAULT 0",
}

SCHEMA = (
    """CREATE TABLE IF NOT EXISTS forum_topic_votes (
        topic_id INTEGER NOT NULL REFERENCES forum_topics(id),
        user_id INTEGER NOT NULL REFERENCES users(id),
        PRIMARY KEY (topic_id, user_id)
    )""",
    """CREATE TABLE IF NOT EXISTS forum_reply_votes (
        reply_id INTEGER NOT NULL REFERENCES forum_replies(id),
        user_id INTEGER NOT NULL REFERENCES users(id),
        PRIMARY KEY (reply_id, user_id)
    )""",
    """CREATE TABLE IF NOT EXISTS forum_member_topics (
        user_id INTEGER NOT NULL REFERENCES users(id),
        topic_id INTEGER NOT NULL REFERENCES forum_topics(id),
        bookmarked INTEGER NOT NULL DEFAULT 0 CHECK (bookmarked IN (0, 1)),
        seen_revision INTEGER NOT NULL DEFAULT -1,
        PRIMARY KEY (user_id, topic_id)
    )""",
    """CREATE TABLE IF NOT EXISTS forum_reports (
        id INTEGER PRIMARY KEY,
        topic_id INTEGER NOT NULL REFERENCES forum_topics(id),
        reply_id INTEGER REFERENCES forum_replies(id),
        user_id INTEGER NOT NULL REFERENCES users(id),
        reason TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        resolved_at TEXT,
        resolved_by INTEGER REFERENCES users(id)
    )""",
    """CREATE UNIQUE INDEX IF NOT EXISTS forum_open_report
       ON forum_reports (user_id, topic_id, COALESCE(reply_id, 0)) WHERE resolved_at IS NULL""",
    """CREATE TABLE IF NOT EXISTS forum_write_log (
        user_id INTEGER NOT NULL REFERENCES users(id),
        bucket TEXT NOT NULL,
        attempted_at INTEGER NOT NULL
    )""",
    "CREATE INDEX IF NOT EXISTS forum_write_log_time ON forum_write_log (attempted_at)",
    "CREATE INDEX IF NOT EXISTS forum_topics_filter ON forum_topics (category, discipline, id) WHERE deleted_at IS NULL",
)


def migrate_forum(conn):
    with conn:
        conn.execute("BEGIN IMMEDIATE")
        for table, columns in (
            ("forum_topics", TOPIC_COLUMNS),
            ("forum_replies", {**POST_COLUMNS, "quote_id": "INTEGER REFERENCES forum_replies(id)"}),
        ):
            existing = {row["name"] for row in conn.execute(f"PRAGMA table_info({table})")}
            for name, definition in columns.items():
                if name not in existing:
                    conn.execute(f"ALTER TABLE {table} ADD COLUMN {name} {definition}")

        for statement in SCHEMA:
            conn.execute(statement)

        conn.executemany("UPDATE forum_topics SET category = ? WHERE category = ?", (
            ("Route Beta & Spray", "Climbing areas"),
            ("Gear & Shoes", "Equipment"),
            ("Trip Reports", "Trip planning"),
        ))
