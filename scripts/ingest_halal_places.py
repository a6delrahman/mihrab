"""Halal places in Switzerland for the platform's Find area: restaurants,
butchers and shops that OpenStreetMap mappers tagged as halal.

    python3 scripts/ingest_halal_places.py                 # fetch, write Parquet/JSONL, register in DuckDB
    python3 scripts/ingest_halal_places.py --skip-duckdb   # files only (while the app holds the DuckDB file)
    python3 scripts/ingest_halal_places.py --register-only # only (re)register the written Parquet in DuckDB

Every entry is a community report, not a certificate: OpenStreetMap holds no
record of who certified a place. `halal_status` says how strong the report is:

    only     tagged diet:halal=only, or a butcher tagged butcher=halal
             (everything served or sold is halal)
    options  tagged diet:halal=yes or with a halal cuisine (halal food is offered)
    name     not tagged as halal, but "halal" is in the name
    member   not from OpenStreetMap: a member of the platform reports the
             place as halal (MEMBER_PLACES below)

Canton, city and postcode missing in OpenStreetMap are filled from the
coordinates with Nominatim, as in ingest_swiss_directory.py (same cache).

Writes data/ring1_golden_corpus/{parquet,jsonl}/halal_places.* and the
halal_places table in ring1_knowledge.duckdb.
"""

import argparse
import asyncio
import json
from pathlib import Path
from typing import List, Optional

import duckdb
import httpx
import pyarrow as pa
import pyarrow.parquet as pq
from pydantic import BaseModel

from ingest_swiss_directory import DATA_DIR, JSONL_DIR, OVERPASS_URLS, PARQUET_DIR, fill_places


class HalalPlace(BaseModel):
    node_id: str  # place:osm:node:123
    name: str
    category: str  # restaurant | butcher | shop
    kind: str  # the OpenStreetMap kind: restaurant, fast_food, cafe, butcher, supermarket, convenience…
    cuisine: List[str] = []
    halal_status: str  # only | options | name | member
    canton: str
    city: str
    postal_code: Optional[str] = None
    street_address: Optional[str] = None
    latitude: float
    longitude: float
    phone: Optional[str] = None
    email: Optional[str] = None
    website: Optional[str] = None
    opening_hours: Optional[str] = None
    osm_url: str
    source: str = "OpenStreetMap"


def member(slug: str, **fields) -> HalalPlace:
    return HalalPlace(node_id=f"place:member:{slug}", category="shop", kind="supermarket", halal_status="member", osm_url="", source="Added by a member", **fields)


# Places a member of the platform reported as halal. OpenStreetMap knows most
# of them as shops, without a halal tag, and the shops' own websites do not
# say halal, so the report is all the claim rests on.
# Added at the owner's request on 16 November 2026; addresses, phone numbers
# and opening hours are from aksafood.ch and from OpenStreetMap (Optimal Food).
MEMBER_PLACES: List[HalalPlace] = [
    member("aksa-affoltern", name="AKSA Food Zürich-Affoltern", canton="ZH", city="Zürich", postal_code="8046", street_address="Wehntalerstrasse 280",
           latitude=47.41128, longitude=8.52632, phone="+41 43 960 19 80", email="info@aksafood.ch", website="https://aksafood.ch", opening_hours="Mo-Sa 08:00-20:00"),
    member("aksa-schwamendingen", name="AKSA Food Zürich-Schwamendingen", canton="ZH", city="Zürich", postal_code="8051", street_address="Überlandstrasse 441",
           latitude=47.40585, longitude=8.59221, phone="+41 43 399 90 01", email="schwamendingen@aksafood.ch", website="https://aksafood.ch", opening_hours="Mo-Sa 08:00-20:00"),
    member("aksa-spreitenbach", name="AKSA Food Spreitenbach", canton="AG", city="Spreitenbach", postal_code="8957", street_address="Güterstrasse 9",
           latitude=47.42805, longitude=8.35973, phone="+41 56 401 10 10", email="spreitenbach@aksafood.ch", website="https://aksafood.ch", opening_hours="Mo-Sa 08:00-20:00"),
    member("aksa-aarburg", name="AKSA Food Aarburg", canton="AG", city="Aarburg", postal_code="4663", street_address="Oltnerstrasse 93",
           latitude=47.33246, longitude=7.90534, phone="+41 62 559 02 58", email="aarburg@aksafood.ch", website="https://aksafood.ch", opening_hours="Mo-Sa 08:00-19:00; Su 08:00-17:00"),
    member("optimal-food-ruemlang", name="Optimal Food Peksan", canton="ZH", city="Rümlang", postal_code="8153", street_address="Meienbreitenstrasse 15",
           latitude=47.45903, longitude=8.52539, phone="+41 44 945 02 20", email="info@optimalfood.ch", website="https://www.optimalfood.ch", opening_hours="Mo-Fr 08:00-20:00; Sa 08:00-18:00"),
]

OVERPASS_QUERY = """
[out:json][timeout:90];
area["ISO3166-1"="CH"][admin_level=2]->.switzerland;
(
  nwr["diet:halal"~"^(yes|only)$"](area.switzerland);
  nwr["amenity"~"^(restaurant|fast_food|cafe|food_court)$"]["cuisine"~"halal",i](area.switzerland);
  nwr["shop"]["name"~"halal|helal",i](area.switzerland);
  nwr["amenity"~"^(restaurant|fast_food|cafe)$"]["name"~"halal|helal",i](area.switzerland);
  nwr["shop"="butcher"]["butcher"~"halal",i](area.switzerland);
);
out center tags;
"""

EATING = {"restaurant", "fast_food", "cafe", "food_court", "ice_cream", "bar", "pub"}


def to_place(el: dict) -> Optional[HalalPlace]:
    tags = el.get("tags", {})
    name = tags.get("name") or tags.get("name:de") or tags.get("name:fr") or tags.get("name:it")
    lat = el.get("lat") or el.get("center", {}).get("lat")
    lon = el.get("lon") or el.get("center", {}).get("lon")
    if not name or lat is None or lon is None:
        return None
    # Closed for good, or not a place to eat or shop.
    if any(k.startswith(("disused:", "abandoned:", "was:")) for k in tags) and not (tags.get("amenity") or tags.get("shop")):
        return None
    amenity, shop = tags.get("amenity"), tags.get("shop")
    if shop == "butcher":
        category, kind = "butcher", "butcher"
    elif amenity in EATING:
        category, kind = "restaurant", amenity
    elif shop:
        category, kind = "shop", shop
    else:
        return None
    diet = tags.get("diet:halal")
    # A butcher tagged as a halal butcher sells halal meat only; a halal cuisine
    # tag says halal food is served, without saying that nothing else is.
    if diet == "only" or "halal" in tags.get("butcher", "").lower():
        status = "only"
    elif diet == "yes" or "halal" in tags.get("cuisine", "").lower():
        status = "options"
    else:
        status = "name"
    street = f"{tags.get('addr:street', '')} {tags.get('addr:housenumber', '')}".strip() or None
    return HalalPlace(
        node_id=f"place:osm:{el['type']}:{el['id']}",
        name=name,
        category=category,
        kind=kind,
        cuisine=[c.strip() for c in tags.get("cuisine", "").split(";") if c.strip() and c.strip().lower() != "halal"],
        halal_status=status,
        canton=tags.get("addr:state") or "CH",
        city=tags.get("addr:city") or tags.get("addr:suburb") or "Switzerland",
        postal_code=tags.get("addr:postcode"),
        street_address=street,
        latitude=float(lat),
        longitude=float(lon),
        phone=tags.get("contact:phone") or tags.get("phone"),
        email=tags.get("contact:email") or tags.get("email"),
        website=tags.get("contact:website") or tags.get("website") or tags.get("url"),
        opening_hours=tags.get("opening_hours"),
        osm_url=f"https://www.openstreetmap.org/{el['type']}/{el['id']}",
    )


async def fetch_places() -> List[HalalPlace]:
    print("Querying OpenStreetMap Overpass for halal places in Switzerland...")
    elements = None
    async with httpx.AsyncClient(timeout=150.0, headers={"User-Agent": "Mihrab/1.0 (Swiss halal places build)"}) as client:
        for url in OVERPASS_URLS:
            for attempt in range(4):
                try:
                    resp = await client.post(url, data={"data": OVERPASS_QUERY})
                    resp.raise_for_status()
                    elements = resp.json().get("elements", [])
                    break
                except (httpx.HTTPError, ValueError) as e:
                    wait = 5 * 2**attempt
                    print(f"  {url}: {type(e).__name__} {str(e)[:80]}; retrying in {wait}s")
                    await asyncio.sleep(wait)
            if elements is not None:
                break
    if elements is None:
        raise SystemExit("OpenStreetMap Overpass is unavailable; try again later.")
    places = {p.node_id: p for p in (to_place(el) for el in elements) if p}
    print(f"Retrieved {len(places)} named halal places ({len(elements)} OpenStreetMap elements).")
    return list(places.values())


def register(parquet_path: Path) -> None:
    con = duckdb.connect(database=str(DATA_DIR / "ring1_knowledge.duckdb"))
    try:
        con.execute(f"CREATE OR REPLACE TABLE halal_places AS SELECT * FROM '{parquet_path}';")
        total = con.execute("SELECT COUNT(*) FROM halal_places").fetchone()[0]
        # Read-only readers (the app) do not replay the write-ahead log.
        con.execute("CHECKPOINT")
        print(f"Registered {total} rows as halal_places in DuckDB.")
    finally:
        con.close()


async def main(skip_duckdb: bool):
    places = await fetch_places()
    await fill_places(places)
    places += MEMBER_PLACES
    dicts = [p.model_dump() for p in sorted(places, key=lambda p: (p.canton, p.city, p.name))]
    with open(JSONL_DIR / "halal_places.jsonl", "w", encoding="utf-8") as f:
        for d in dicts:
            f.write(json.dumps(d, ensure_ascii=False) + "\n")
    parquet_path = PARQUET_DIR / "halal_places.parquet"
    pq.write_table(pa.Table.from_pylist(dicts), parquet_path, compression="zstd")
    count = lambda key, value: sum(1 for d in dicts if d[key] == value)
    print(
        f"Wrote {len(dicts)} places: {count('category', 'restaurant')} restaurants, {count('category', 'butcher')} butchers, "
        f"{count('category', 'shop')} shops; halal only {count('halal_status', 'only')}, halal options {count('halal_status', 'options')}, "
        f"by name {count('halal_status', 'name')}, member reports {count('halal_status', 'member')}."
    )
    if skip_duckdb:
        print("Skipped DuckDB (--skip-duckdb). Register later with --register-only.")
        return
    register(parquet_path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--skip-duckdb", action="store_true", help="write Parquet/JSONL only")
    parser.add_argument("--register-only", action="store_true", help="register the written Parquet in DuckDB, without fetching")
    args = parser.parse_args()
    if args.register_only:
        register(PARQUET_DIR / "halal_places.parquet")
    else:
        asyncio.run(main(args.skip_duckdb))
