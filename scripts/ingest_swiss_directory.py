"""Swiss directory for "Ask a Local Expert": curated umbrella federations,
chaplaincies and institutes, plus named mosques from OpenStreetMap.

    python3 scripts/ingest_swiss_directory.py              # fetch, write Parquet/JSONL, register in DuckDB
    python3 scripts/ingest_swiss_directory.py --skip-duckdb   # files only (while the app holds the DuckDB file)
    python3 scripts/ingest_swiss_directory.py --register-only # only (re)register the written Parquet in DuckDB

OpenStreetMap entries rarely carry a Swiss canton (addr:state) and often no
city or postcode, so those are filled in by reverse-geocoding the
coordinates with Nominatim (1 request/second, cached in
data/ring1_golden_corpus/cache/nominatim.json).

Writes data/ring1_golden_corpus/{parquet,jsonl}/swiss_institutions.* relative
to the repository root, and the swiss_institutions table in
ring1_knowledge.duckdb. `pnpm mihrab:seed --rebuild-catalog` also registers it.
"""

import argparse
import asyncio
import json
import os
from pathlib import Path
from typing import List, Optional

import duckdb
import httpx
import pyarrow as pa
import pyarrow.parquet as pq
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = Path(os.environ.get("MIHRAB_CORPUS_DIR", ROOT / "data" / "ring1_golden_corpus"))
PARQUET_DIR = DATA_DIR / "parquet"
JSONL_DIR = DATA_DIR / "jsonl"
for d in (PARQUET_DIR, JSONL_DIR):
    d.mkdir(parents=True, exist_ok=True)


class SwissIslamicInstitution(BaseModel):
    node_id: str = Field(..., description="Unique ID, e.g., inst:ch:vioz or inst:osm:123456")
    name: str
    institution_type: str  # umbrella_federation | mosque | chaplaincy_seelsorge | academic_institute | cultural_center
    canton: str  # ZH, BE, BS, GE, VD, SG, AG, FR, etc.
    city: str
    postal_code: Optional[str] = None
    street_address: Optional[str] = None
    latitude: float
    longitude: float
    phone: Optional[str] = None
    email: Optional[str] = None
    website: Optional[str] = None
    languages: List[str] = Field(default_factory=list)  # de, fr, it, en, ar, tr, sq, bs
    umbrella_affiliation: Optional[str] = None  # FIDS, VIOZ, UVAM, IKB, etc.
    services_offered: List[str] = Field(default_factory=list)
    verified_tier: str = "curated_official"  # curated_official | osm_community


# 1. CURATED OFFICIAL SWISS UMBRELLA ORGANIZATIONS, CHAPLAINCIES & MAJOR CENTERS
CURATED_SWISS_INSTITUTIONS: List[SwissIslamicInstitution] = [
    SwissIslamicInstitution(
        node_id="inst:ch:fids",
        name="FIDS / FOIS – Föderation Islamischer Dachorganisationen Schweiz",
        institution_type="umbrella_federation",
        canton="ZH",
        city="Regensdorf",
        postal_code="8105",
        street_address="Bahnstrasse 80",
        latitude=47.4398,
        longitude=8.4687,
        website="https://fids.ch",
        email="info@fids.ch",
        languages=["de", "fr", "it", "en", "ar"],
        umbrella_affiliation="FIDS",
        services_offered=["National Umbrella Organization", "Public Inquiries", "Interreligious Dialogue", "Community Referral"],
    ),
    SwissIslamicInstitution(
        node_id="inst:ch:vioz",
        name="VIOZ – Vereinigung der Islamischen Organisationen in Zürich",
        institution_type="umbrella_federation",
        canton="ZH",
        city="Zürich",
        postal_code="8005",
        street_address="Pfingstweidstrasse 28",
        latitude=47.3892,
        longitude=8.5137,
        phone="+41 43 205 21 79",
        email="info@vioz.ch",
        website="https://www.vioz.ch",
        languages=["de", "en", "ar"],
        umbrella_affiliation="FIDS / VIOZ",
        services_offered=["Mosque Tours (Moscheeführungen)", "General Q&A", "School & Media Inquiries", "Cantonal Referral (41 Member Orgs)"],
    ),
    SwissIslamicInstitution(
        node_id="inst:ch:seelsorge_zh",
        name="Muslimische Seelsorge Zürich (24h Chaplaincy & UZH/ETH)",
        institution_type="chaplaincy_seelsorge",
        canton="ZH",
        city="Zürich",
        postal_code="8005",
        street_address="Pfingstweidstrasse 28",
        latitude=47.3892,
        longitude=8.5137,
        phone="+41 43 205 21 29",
        email="info@islam-seelsorge.ch",
        website="https://www.islam-seelsorge.ch",
        languages=["de", "en", "ar", "tr", "bs", "sq"],
        umbrella_affiliation="VIOZ",
        services_offered=["24/7 Spiritual Counseling (Telefonseelsorge)", "University Chaplaincy (UZH & ETH)", "Personal & Family Support"],
    ),
    SwissIslamicInstitution(
        node_id="inst:ch:sig_regensdorf",
        name="SIG – Schweizerische Islamische Gemeinschaft (Bildungszentrum)",
        institution_type="cultural_center",
        canton="ZH",
        city="Regensdorf",
        postal_code="8105",
        street_address="Bahnstrasse 80",
        latitude=47.4398,
        longitude=8.4687,
        website="https://www.sig-net.ch",
        email="info@sig-net.ch",
        languages=["de", "ar", "tr"],
        umbrella_affiliation="FIDS / VIOZ",
        services_offered=["Islamic Education", "Religious Guidance", "Community Seminars"],
    ),
    SwissIslamicInstitution(
        node_id="inst:ch:islamisches_zentrum_zh",
        name="Stiftung Islamisches Zentrum Zürich (Mahmud Moschee)",
        institution_type="mosque",
        canton="ZH",
        city="Zürich",
        postal_code="8008",
        street_address="Forchstrasse 323",
        latitude=47.3524,
        longitude=8.5754,
        phone="+41 44 422 22 43",
        website="https://www.ahmadiyya.ch",
        languages=["de", "en", "ur", "ar"],
        services_offered=["Open Mosque Visits", "Dialogues"],
    ),
    SwissIslamicInstitution(
        node_id="inst:ch:ikb_bern",
        name="IKB – Islamischer Kantonalverband Bern",
        institution_type="umbrella_federation",
        canton="BE",
        city="Bern",
        postal_code="3012",
        street_address="Gertrud-Woker-Strasse 2",
        latitude=46.9585,
        longitude=7.4278,
        website="https://www.ikb-bern.ch",
        email="info@ikb-bern.ch",
        languages=["de", "fr", "ar"],
        umbrella_affiliation="FIDS",
        services_offered=["Canton Bern Mosque Referral", "Educational Inquiries", "Interfaith Dialogue"],
    ),
    SwissIslamicInstitution(
        node_id="inst:ch:bmk_basel",
        name="BMK – Basler Muslim Kommission",
        institution_type="umbrella_federation",
        canton="BS",
        city="Basel",
        postal_code="4053",
        street_address="Leimgrubenweg 9b",
        latitude=47.5376,
        longitude=7.6062,
        website="https://www.bmk-online.ch",
        email="info@bmk-online.ch",
        languages=["de", "en", "ar", "tr"],
        umbrella_affiliation="FIDS",
        services_offered=["Basel Mosque Network", "Guided Tours", "Religious Questions"],
    ),
    SwissIslamicInstitution(
        node_id="inst:ch:digo_ostschweiz",
        name="DIGO – Dachverband islamischer Gemeinden der Ostschweiz",
        institution_type="umbrella_federation",
        canton="SG",
        city="Wil",
        postal_code="9500",
        street_address="Rosenstrasse 45",
        latitude=47.4646,
        longitude=9.0487,
        website="https://www.digo.ch",
        email="info@digo.ch",
        languages=["de", "ar", "tr", "sq", "bs"],
        umbrella_affiliation="FIDS",
        services_offered=["Eastern Switzerland Mosque Referral", "Mosque Tours", "Community Support"],
    ),
    SwissIslamicInstitution(
        node_id="inst:ch:vam_aargau",
        name="VAM – Verband Aargauer Muslime",
        institution_type="umbrella_federation",
        canton="AG",
        city="Koblenz",
        postal_code="5322",
        street_address="Hinterofenstrasse 31",
        latitude=47.6042,
        longitude=8.2375,
        website="https://www.vam-ag.ch",
        email="info@vam-ag.ch",
        languages=["de", "ar", "tr", "sq"],
        umbrella_affiliation="FIDS",
        services_offered=["Canton Aargau Mosque Directory", "Public Relations", "Chaplaincy Referral"],
    ),
    SwissIslamicInstitution(
        node_id="inst:ch:uvam_vaud",
        name="UVAM – Union Vaudoise des Associations Musulmanes",
        institution_type="umbrella_federation",
        canton="VD",
        city="Lausanne",
        postal_code="1000",
        street_address="Case Postale 345",
        latitude=46.5197,
        longitude=6.6323,
        phone="+41 77 449 81 55",
        email="info@uvam.ch",
        website="https://uvam.ch",
        languages=["fr", "ar", "en"],
        umbrella_affiliation="FIDS",
        services_offered=["Romandie Support Groups", "Mosque Directory Vaud", "Community Accompaniment"],
    ),
    SwissIslamicInstitution(
        node_id="inst:ch:fondation_culturelle_geneve",
        name="Fondation Culturelle Islamique de Genève (Mosquée de Genève)",
        institution_type="mosque",
        canton="GE",
        city="Genève",
        postal_code="1209",
        street_address="Chemin Colladon 34",
        latitude=46.2233,
        longitude=6.1227,
        phone="+41 22 798 37 11",
        website="https://www.fcigeneve.ch",
        languages=["fr", "ar", "en"],
        services_offered=["Imam Consultation", "Guided Visits", "Educational Courses"],
    ),
    # Added at the owner's request (16 Nov 2026); details from the centre's own website.
    SwissIslamicInstitution(
        node_id="inst:ch:izz_glattbrugg",
        name="Islamisches Zentrum Zürich (Zurich Islamic Center, Opfikon-Glattbrugg)",
        institution_type="mosque",
        canton="ZH",
        city="Glattbrugg",
        postal_code="8152",
        street_address="Müllackerstrasse 36",
        latitude=47.4367,
        longitude=8.5696,
        phone="+41 44 241 13 31",
        email="islamyzentrum@gmail.com",
        website="https://www.islamy.ch",
        languages=["de"],
        services_offered=["Friday Prayer 13:00", "Lectures", "Funeral Support", "Ramadan Iftar"],
    ),
    SwissIslamicInstitution(
        node_id="inst:ch:szig_fribourg",
        name="SZIG / CSIS – Schweizerisches Zentrum für Islam und Gesellschaft (Univ. Fribourg)",
        institution_type="academic_institute",
        canton="FR",
        city="Fribourg",
        postal_code="1700",
        street_address="Rue du Criblet 13",
        latitude=46.8055,
        longitude=7.1525,
        phone="+41 26 300 90 50",
        email="szig@unifr.ch",
        website="https://www.unifr.ch/szig",
        languages=["de", "fr", "en"],
        services_offered=["Academic Islamic Theology", "Imam & Chaplain Continuing Education", "Publications & Research"],
    ),
]

# The main Overpass server, then a public mirror of the same OSM data; both
# are often busy, so each is retried with backoff.
OVERPASS_URLS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
OVERPASS_QUERY = """
[out:json][timeout:60];
area["ISO3166-1"="CH"][admin_level=2]->.switzerland;
(
  nwr["amenity"="place_of_worship"]["religion"="muslim"](area.switzerland);
  nwr["building"="mosque"](area.switzerland);
  nwr["amenity"="community_centre"]["religion"="muslim"](area.switzerland);
  nwr["office"="religion"]["religion"="muslim"](area.switzerland);
);
out center tags;
"""


async def fetch_osm_swiss_mosques() -> List[SwissIslamicInstitution]:
    print("🇨🇭 Querying OpenStreetMap Overpass API for all mosques & Islamic centers in Switzerland...")
    elements = None
    async with httpx.AsyncClient(timeout=120.0, headers={"User-Agent": "Mihrab/1.0 (Swiss directory)"}) as client:
        for url in OVERPASS_URLS:
            for attempt in range(4):
                try:
                    resp = await client.post(url, data={"data": OVERPASS_QUERY})
                    resp.raise_for_status()
                    elements = resp.json().get("elements", [])
                    break
                except (httpx.HTTPError, ValueError) as e:
                    wait = 5 * 2**attempt
                    print(f"  {url}: {type(e).__name__} {str(e)[:80]} — retrying in {wait}s")
                    await asyncio.sleep(wait)
            if elements is not None:
                break
    if elements is None:
        raise SystemExit("OpenStreetMap Overpass is unavailable; try again later.")

    osm_nodes: List[SwissIslamicInstitution] = []
    for el in elements:
        tags = el.get("tags", {})
        name = (
            tags.get("name")
            or tags.get("name:de")
            or tags.get("name:fr")
            or tags.get("name:it")
            or tags.get("official_name")
        )
        if not name:
            continue

        lat = el.get("lat") or el.get("center", {}).get("lat")
        lon = el.get("lon") or el.get("center", {}).get("lon")
        if lat is None or lon is None:
            continue

        street = tags.get("addr:street", "")
        housenumber = tags.get("addr:housenumber", "")
        full_street = f"{street} {housenumber}".strip() or None

        phone = tags.get("contact:phone") or tags.get("phone")
        website = tags.get("contact:website") or tags.get("website") or tags.get("url")
        email = tags.get("contact:email") or tags.get("email")

        osm_nodes.append(
            SwissIslamicInstitution(
                node_id=f"inst:osm:{el['type']}:{el['id']}",
                name=name,
                institution_type="mosque",
                canton=tags.get("addr:state") or "CH",
                city=tags.get("addr:city") or tags.get("addr:suburb") or "Switzerland",
                postal_code=tags.get("addr:postcode"),
                street_address=full_street,
                latitude=float(lat),
                longitude=float(lon),
                phone=phone,
                email=email,
                website=website,
                languages=["de", "fr", "ar"],
                services_offered=["Local Prayer & Community Center"],
                verified_tier="osm_community",
            )
        )
    print(f"📍 Retrieved {len(osm_nodes)} named locations from OpenStreetMap Switzerland.")
    return osm_nodes


NOMINATIM_URL = "https://nominatim.openstreetmap.org/reverse"
CACHE_FILE = DATA_DIR / "cache" / "nominatim.json"


async def fill_places(records: List[SwissIslamicInstitution]) -> None:
    """Canton, city and postcode from coordinates, where OSM lacks them."""
    todo = [r for r in records if r.canton == "CH" or r.city == "Switzerland" or not r.postal_code]
    if not todo:
        return
    CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
    cache = json.loads(CACHE_FILE.read_text()) if CACHE_FILE.exists() else {}
    print(f"🗺  Reverse-geocoding {len(todo)} places with Nominatim (cached: {sum(1 for r in todo if f'{r.latitude:.5f},{r.longitude:.5f}' in cache)})...")
    async with httpx.AsyncClient(timeout=30.0, headers={"User-Agent": "Mihrab/1.0 (Swiss mosque directory build)"}) as client:
        for r in todo:
            key = f"{r.latitude:.5f},{r.longitude:.5f}"
            if key not in cache:
                try:
                    resp = await client.get(
                        NOMINATIM_URL,
                        params={"format": "jsonv2", "lat": r.latitude, "lon": r.longitude, "zoom": 18, "addressdetails": 1},
                    )
                    resp.raise_for_status()
                    cache[key] = resp.json().get("address", {})
                except (httpx.HTTPError, ValueError) as e:
                    print(f"  {r.name}: {type(e).__name__}; left as is")
                    cache[key] = None
                # Nominatim's usage policy: at most one request per second.
                await asyncio.sleep(1.1)
            address = cache[key] or {}
            iso = address.get("ISO3166-2-lvl4", "")
            if r.canton == "CH" and iso.startswith("CH-"):
                r.canton = iso[3:]
            if r.city == "Switzerland":
                r.city = address.get("city") or address.get("town") or address.get("village") or address.get("municipality") or r.city
            if not r.postal_code and address.get("postcode"):
                r.postal_code = address["postcode"]
            if not r.street_address and address.get("road"):
                r.street_address = f"{address['road']} {address.get('house_number', '')}".strip()
    CACHE_FILE.write_text(json.dumps(cache, ensure_ascii=False, indent=1))
    unresolved = sum(1 for r in todo if r.canton == "CH")
    print(f"   cantons resolved for {len(todo) - unresolved}/{len(todo)}")


def register(parquet_path: Path) -> None:
    con = duckdb.connect(database=str(DATA_DIR / "ring1_knowledge.duckdb"))
    try:
        con.execute(f"CREATE OR REPLACE TABLE swiss_institutions AS SELECT * FROM '{parquet_path}';")
        total = con.execute("SELECT COUNT(*) FROM swiss_institutions").fetchone()[0]
        # Read-only readers (the app) do not replay the write-ahead log.
        con.execute("CHECKPOINT")
        print(f"✅ Registered {total} rows as swiss_institutions in DuckDB.")
    finally:
        con.close()


async def main(skip_duckdb: bool):
    osm_records = await fetch_osm_swiss_mosques()
    await fill_places(osm_records)
    all_records = CURATED_SWISS_INSTITUTIONS + osm_records

    dicts = [r.model_dump() for r in all_records]

    jsonl_path = JSONL_DIR / "swiss_institutions.jsonl"
    with open(jsonl_path, "w", encoding="utf-8") as f:
        for d in dicts:
            f.write(json.dumps(d, ensure_ascii=False) + "\n")

    parquet_path = PARQUET_DIR / "swiss_institutions.parquet"
    pq.write_table(pa.Table.from_pylist(dicts), parquet_path, compression="zstd")
    with_contact = sum(1 for d in dicts if d["phone"] or d["website"] or d["email"])
    print(f"✅ Wrote {len(dicts)} Swiss institutions ({with_contact} with direct phone/web/email) to {parquet_path} & {jsonl_path}")

    if skip_duckdb:
        print("ℹ Skipped DuckDB (--skip-duckdb). Register later with this script or `pnpm mihrab:seed --rebuild-catalog`.")
        return
    register(parquet_path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--skip-duckdb", action="store_true", help="write Parquet/JSONL only")
    parser.add_argument("--register-only", action="store_true", help="register the written Parquet in DuckDB, without fetching")
    args = parser.parse_args()
    if args.register_only:
        register(PARQUET_DIR / "swiss_institutions.parquet")
    else:
        asyncio.run(main(args.skip_duckdb))
