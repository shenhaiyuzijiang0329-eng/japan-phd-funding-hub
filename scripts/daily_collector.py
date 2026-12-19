import os, json, re, time, hashlib
from urllib.parse import urlparse, urlunparse
from datetime import datetime, timezone
import requests

GOOGLE_KEY = os.environ["GOOGLE_CSE_API_KEY"]
GOOGLE_CX = os.environ["GOOGLE_CSE_CX"]
SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SERVICE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
OWNER_ID = os.environ["SUPABASE_OWNER_USER_ID"]
QUERIES_FILE = os.path.join(os.path.dirname(__file__), "search_queries.json")

def canonical_url(url: str) -> str:
    p = urlparse(url)
    # Remove fragments and common tracking parameters; retain meaningful query strings.
    query = "&".join(x for x in p.query.split("&")
                     if x and not x.lower().startswith(("utm_", "fbclid=", "gclid=")))
    return urlunparse((p.scheme, p.netloc.lower(), p.path.rstrip("/"), "", query, ""))

def google_search(query: str):
    endpoint = "https://www.googleapis.com/customsearch/v1"
    params = {
        "key": GOOGLE_KEY, "cx": GOOGLE_CX, "q": query,
        "dateRestrict": "d3", "num": 10, "sort": "date"
    }
    response = requests.get(endpoint, params=params, timeout=30)
    response.raise_for_status()
    return response.json().get("items", [])

def main():
    with open(QUERIES_FILE, encoding="utf-8") as f:
        queries = json.load(f)

    found = {}
    for entry in queries:
        try:
            results = google_search(entry["query"])
            for item in results:
                link = canonical_url(item.get("link", ""))
                title = (item.get("title") or "").strip()
                snippet = (item.get("snippet") or "").strip()
                if not link or not title:
                    continue
                # Search results are untrusted discovery leads, never treated as verified facts.
                found[link] = {
                    "owner_id": OWNER_ID,
                    "title": title[:500],
                    "snippet": snippet[:4000],
                    "source_url": link,
                    "source_domain": urlparse(link).netloc,
                    "published_at": None,
                    "search_query": entry["query"][:1000],
                    "language": entry.get("language", "unknown"),
                    "review_status": "待审核"
                }
            time.sleep(0.2)
        except Exception as exc:
            print(f"Search failed for {entry['query']}: {exc}")

    rows = list(found.values())
    if not rows:
        print("No new discovery results returned.")
        return

    endpoint = f"{SUPABASE_URL}/rest/v1/discovered_notices"
    headers = {
        "apikey": SERVICE_KEY,
        "Authorization": f"Bearer {SERVICE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal"
    }
    # Upsert by owner_id + source_url prevents repeated daily notices.
    response = requests.post(endpoint, params={"on_conflict":"owner_id,source_url"},
                             headers=headers, json=rows, timeout=60)
    response.raise_for_status()
    print(f"Upserted {len(rows)} official-source discovery leads into review inbox.")

if __name__ == "__main__":
    main()
