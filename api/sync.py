import httpx
from database import get_db

OPENBETA_URL = "https://api.openbeta.io"

QUERY = """
query GetAreas($limit: Int, $offset: Int) {
  areas(filter: {area_name: {match: ""}}, limit: $limit, offset: $offset) {
    area_name
    uuid
    totalClimbs
    metadata { lat lng }
  }
}
"""

async def fetch_events():
    conn = get_db()
    count = 0
    target = 200
    limit = 100

    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            offset = 0
            while count < target:
                r = await client.post(
                    OPENBETA_URL,
                    json={"query": QUERY, "variables": {"limit": limit, "offset": offset}},
                    headers={"Content-Type": "application/json"},
                )
                if r.status_code != 200:
                    print(f"OpenBeta returned {r.status_code}: {r.text[:200]}")
                    break

                data = r.json()
                if "errors" in data:
                    print(f"GraphQL errors: {data['errors']}")
                    break

                areas = data.get("data", {}).get("areas", [])
                if not areas:
                    print("No more areas returned.")
                    break

                for area in areas:
                    if count >= target:
                        break

                    name = area.get("area_name", "Unknown Area")
                    uuid = area.get("uuid", "")
                    total = area.get("totalClimbs", 0) or 0
                    meta = area.get("metadata") or {}
                    lat, lng = meta.get("lat"), meta.get("lng")

                    desc = f"Climbing area with {total} routes."

                    conn.execute("""
                        INSERT OR IGNORE INTO events
                        (slug, title, type, event_date, description, lat, lng, routes_count)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """, (
                        uuid, name, "climbing_area", "", desc,
                        lat, lng, total
                    ))
                    count += 1

                offset += limit
                print(f"Loaded {count} areas...")
                if len(areas) < limit:
                    break

        conn.commit()
        print(f"OpenBeta: loaded {count} areas total")
    except Exception as e:
        print(f"OpenBeta error: {e}")
    finally:
        conn.close()

    return count