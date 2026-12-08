import httpx
import asyncio
from database import get_db

async def enrich():
    conn = get_db()

    rows = conn.execute(
        "SELECT id, title, lat, lng FROM events WHERE lat IS NOT NULL AND lng IS NOT NULL AND (country IS NULL OR country = '')"
    ).fetchall()

    print(f"Found {len(rows)} events to enrich")

    async with httpx.AsyncClient(timeout=15.0) as client:
        for i, row in enumerate(rows, 1):
            try:
                r = await client.get(
                    "https://nominatim.openstreetmap.org/reverse",
                    params={"lat": row["lat"], "lon": row["lng"], "format": "json", "zoom": 10},
                    headers={"User-Agent": "ClimbingCatalog/1.0 (educational project)"},
                )
                if r.status_code == 200:
                    data = r.json()
                    address = data.get("address", {})
                    country = address.get("country", "")
                    region = address.get("state", "") or address.get("region", "")
                    location = address.get("county", "") or address.get("city", "")

                    conn.execute(
                        "UPDATE events SET country = ?, region = ?, location = ? WHERE id = ?",
                        (country, region, location, row["id"])
                    )
                    conn.commit()
                    print(f"[{i}/{len(rows)}] {row['title']} → {country} / {region}")
            except Exception as e:
                print(f"[{i}] error: {e}")

            await asyncio.sleep(1)

    conn.close()
    print("Done")

if __name__ == "__main__":
    asyncio.run(enrich())