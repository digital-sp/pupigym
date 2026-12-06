#!/usr/bin/env python3
"""Search for Pupi Gym demos, verify candidates with YouTube oEmbed, and save confirmed IDs.

Uses only Python's standard library. Unverified exercises are left untouched.
"""

from __future__ import annotations

import json
import re
import sys
import time
import unicodedata
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote_plus
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "data" / "exercises.js"
if not SOURCE.exists():
    SOURCE = ROOT / "exercises.js"

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "Chrome/124.0 Safari/537.36"
)
TIMEOUT = 25
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
STOP_WORDS = {
    "exercise", "exercises", "proper", "form", "demonstration", "demo",
    "animation", "animated", "3d", "the", "and", "with", "de", "del",
    "la", "el", "en", "con", "para", "una", "un", "por", "how", "to",
    "tutorial", "technique", "correcta", "correcto", "tecnica",
}
SEARCH_NAMES = {
    "ex-peck-deck": "pec deck machine chest fly",
    "ex-jalon-pecho": "cable lat pulldown",
    "ex-remo-mancuerna": "single arm dumbbell row",
    "ex-gemelos-pie": "standing machine calf raise",
    "ex-pajaros-maquina": "reverse pec deck rear delt fly machine",
    "ex-curl-barra-z": "ez bar bicep curl",
    "ex-curl-scott": "preacher curl ez bar",
    "ex-press-frances": "ez bar french press triceps extension",
    "ex-curl-polea": "low cable bicep curl",
    "ex-triceps-cuerda": "rope cable triceps pushdown",
    "ex-ext-cabeza-manc": "overhead dumbbell triceps extension",
    "ex-patada-polea": "cable triceps kickback",
    "ex-rueda-ab": "ab wheel rollout",
    "ex-plus-02": "decline barbell bench press",
    "ex-plus-04": "converging chest press machine",
    "ex-plus-05": "close grip barbell bench press",
    "ex-plus-06": "incline push up",
    "ex-plus-07": "decline push up feet elevated",
    "ex-plus-09": "low to high cable crossover chest fly",
    "ex-plus-10": "high to low cable crossover chest fly",
    "ex-plus-11": "chest supported row",
    "ex-plus-14": "neutral grip lat pulldown cable",
    "ex-plus-15": "straight arm cable pulldown",
    "ex-plus-16": "assisted pull up machine",
    "ex-plus-18": "single arm cable row",
    "ex-plus-19": "dumbbell shrug",
    "ex-plus-20": "back extension on bench",
    "ex-plus-23": "plate front raise",
    "ex-plus-24": "machine lateral raise",
    "ex-plus-25": "cable upright row",
    "ex-plus-26": "cable external rotation",
    "ex-plus-29": "high cable bicep curl",
    "ex-plus-30": "ez bar reverse curl",
    "ex-plus-32": "lying dumbbell triceps extension skull crusher",
    "ex-plus-33": "seated french press triceps extension",
    "ex-plus-46": "barbell good morning",
    "ex-plus-47": "assisted nordic curl hamstring",
    "ex-plus-49": "cable glute kickback",
    "ex-plus-53": "seated machine calf raise",
    "ex-plus-54": "leg press calf raise",
}
SEARCH_FALLBACKS = {
    "ex-curl-scott": ("preacher curl machine exercise tutorial", "scott curl with ez bar proper form"),
    "ex-press-frances": ("ez bar skull crusher lying triceps extension", "french press triceps exercise with barbell"),
    "ex-plus-07": ("feet elevated push up decline push up proper form",),
    "ex-plus-09": ("low to high cable fly crossover chest exercise",),
    "ex-plus-10": ("high to low cable fly crossover chest exercise",),
    "ex-jalon-pecho": ("how to do a lat pulldown cable proper form",),
    "ex-press-frances": ("ez bar skull crusher exercise proper form", "lying triceps extension ez bar exercise", "how to do french press barbell triceps"),
    "ex-plus-14": ("neutral grip v bar lat pulldown cable exercise", "close grip v bar pulldown cable proper form"),
    "ex-plus-20": ("45 degree hyperextension back extension exercise bench",),
    "ex-plus-24": ("machine lateral raise exercise proper form",),
    "ex-plus-33": ("seated ez bar french press triceps exercise", "seated overhead triceps extension ez bar", "how to do seated french press"),
    "ex-plus-47": ("assisted nordic hamstring curl exercise tutorial", "band assisted nordic curl hamstrings"),
    "ex-plus-53": ("seated calf raise machine exercise tutorial",),
}
ALIASES = {
    "banca": {"bench"}, "barra": {"barbell", "bar"},
    "mancuerna": {"dumbbell"}, "mancuernas": {"dumbbell"},
    "inclinado": {"incline"}, "declinado": {"decline"},
    "jalon": {"pulldown", "lat", "down"}, "remo": {"row"},
    "dominadas": {"pullup", "pullups", "pull", "up"},
    "sentadilla": {"squat"}, "prensa": {"press", "leg"},
    "muerto": {"deadlift"}, "peso": {"deadlift"},
    "femoral": {"hamstring", "leg"}, "cuadriceps": {"quad", "quads"},
    "gemelo": {"calf", "calves"}, "gemelos": {"calf", "calves"},
    "gluteo": {"glute", "glutes"}, "gluteos": {"glute", "glutes"},
    "polea": {"cable"}, "maquina": {"machine"}, "hombro": {"shoulder"},
    "hombros": {"shoulder"}, "elevacion": {"raise"}, "elevaciones": {"raise"},
    "laterales": {"lateral"}, "fondos": {"dip", "dips"},
    "aperturas": {"fly", "flies"}, "cruce": {"crossover", "cross"},
    "patada": {"kickback"}, "plancha": {"plank"},
    "abdominal": {"abs", "crunch"}, "abdominales": {"abs", "crunch"},
    "biceps": {"biceps"}, "triceps": {"triceps"}, "curl": {"curl"},
    "hip": {"hip"}, "thrust": {"thrust"}, "pallof": {"pallof"},
    "woodchop": {"woodchop", "chop"}, "pull": {"pull"},
}


def get(url: str) -> tuple[int, bytes]:
    request = Request(url, headers={"User-Agent": USER_AGENT, "Accept-Language": "en-US,en;q=0.8,es;q=0.6"})
    try:
        with urlopen(request, timeout=TIMEOUT) as response:
            return response.status, response.read()
    except HTTPError as exc:
        return exc.code, exc.read()


def exercise_objects(source: str) -> list[tuple[str, str, str, int, int, bool]]:
    found = []
    for match in re.finditer(r"\{[^{}]*\}", source, re.S):
        block = match.group(0)
        id_match = re.search(r"(?:\"id\"|'id'|id)\s*:\s*['\"]([^'\"]+)['\"]", block)
        name_match = re.search(r"(?:\"name\"|'name'|name)\s*:\s*['\"]([^'\"]+)['\"]", block)
        if not id_match or not name_match:
            continue
        exercise_id, name = id_match.group(1), name_match.group(1)
        if not exercise_id.startswith("ex-"):
            continue
        equipment_match = re.search(r"(?:\"equipment\"|'equipment'|equipment)\s*:\s*['\"]([^'\"]+)['\"]", block)
        equipment = equipment_match.group(1) if equipment_match else ""
        has_video = bool(re.search(r"(?:\"videoId\"|'videoId'|videoId)\s*:", block))
        found.append((exercise_id, name, equipment, match.start(), match.end(), has_video))
    # Keep one object per stable exercise ID; routines also contain nested objects.
    unique = {}
    for item in found:
        unique[item[0]] = item
    return list(unique.values())


def extract_video_renderers(value):
    if isinstance(value, dict):
        renderer = value.get("videoRenderer")
        if isinstance(renderer, dict):
            video_id = renderer.get("videoId")
            title = "".join(part.get("text", "") for part in renderer.get("title", {}).get("runs", []))
            if video_id and title:
                yield video_id, title
        for child in value.values():
            yield from extract_video_renderers(child)
    elif isinstance(value, list):
        for child in value:
            yield from extract_video_renderers(child)


def initial_data(page: str):
    marker = re.search(r"ytInitialData\s*=\s*", page)
    if not marker:
        raise ValueError("YouTube search response did not contain ytInitialData")
    start = page.find("{", marker.end())
    if start < 0:
        raise ValueError("YouTube search response had no JSON payload")
    depth, quoted, escaped = 0, False, False
    for pos in range(start, len(page)):
        char = page[pos]
        if quoted:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                quoted = False
            continue
        if char == '"':
            quoted = True
        elif char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                return json.loads(page[start : pos + 1])
    raise ValueError("YouTube search JSON was incomplete")


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def score_title(name: str, title: str, equipment: str = "") -> float:
    exercise_words = {word for word in normalize(name).split() if len(word) > 2 and word not in STOP_WORDS}
    title_words = set(normalize(title).split())
    if not exercise_words:
        return 0
    name_norm = normalize(name)
    title_norm = normalize(title)
    variants = (
        ("inclinado", ("incline", "inclined")),
        ("inclinada", ("incline", "inclined")),
        ("incline", ("incline", "inclined")),
        ("declinado", ("decline", "declined")),
        ("declinadas", ("decline", "declined", "feet elevated")),
        ("decline", ("decline", "declined", "feet elevated")),
        ("tumbado", ("lying", "prone", "face down")),
        ("sentado", ("seated", "sitting")),
        ("seated", ("seated", "sitting")),
        ("unilateral", ("unilateral", "single", "one arm", "one leg")),
        ("agarre cerrado", ("close grip", "close grip")),
        ("agarre neutro", ("neutral grip", "neutral")),
        ("goblet", ("goblet",)),
        ("bulgara", ("bulgarian", "split squat")),
        ("bicicleta", ("bicycle", "bicycle crunch")),
        ("en banco", ("bench",)),
        ("assisted", ("assisted", "band assisted", "machine assisted")),
        ("low to high", ("low to high", "low-to-high", "low cable")),
        ("high to low", ("high to low", "high-to-low", "high cable")),
        ("straight arm", ("straight arm", "straight-arm")),
        ("neutral grip", ("neutral grip", "neutral-grip", "v bar", "close grip")),
        ("feet elevated", ("feet elevated", "decline")),
        ("assisted", ("assisted", "band assisted", "machine assisted")),
    )
    for source_term, target_terms in variants:
        if source_term in name_norm and not any(term in title_norm for term in target_terms):
            return 0
    # Require the same movement pattern to keep broad YouTube matches out
    # (for example face pulls for pulldowns or machine dips for bench dips).
    required_patterns = (
        (("jalon", "pulldown", "lat pulldown"), ("pulldown", "lat", "straight arm")),
        (("remo", "row"), ("row",)),
        (("dominada", "pull up"), ("pull up", "pullup", "chin up")),
        (("sentadilla", "squat"), ("squat",)),
        (("prensa", "leg press"), ("leg press",)),
        (("peso muerto", "deadlift"), ("deadlift",)),
        (("curl", "curl"), ("curl", "skull crusher")),
        (("fondos", "dip"), ("dip",)),
        (("flexiones", "push up"), ("push up", "pushup")),
        (("zancadas", "lunge"), ("lunge", "split squat")),
        (("hip thrust", "hip thrust"), ("hip thrust",)),
        (("gemelo", "calf raise"), ("calf raise", "calf raises")),
        (("gemelos", "calf raise"), ("calf raise", "calf raises")),
        (("face pull", "face pull"), ("face pull",)),
        (("pajaros", "reverse fly"), ("reverse fly", "rear delt fly")),
        (("encogimientos", "shrug"), ("shrug",)),
        (("extension lumbar", "back extension"), ("back extension", "hyperextension")),
        (("rotacion externa", "external rotation"), ("external rotation",)),
        (("elevacion frontal", "front raise"), ("front raise",)),
        (("elevacion lateral", "lateral raise"), ("lateral raise",)),
        (("abduccion", "hip abduction"), ("abduction",)),
        (("plancha", "plank"), ("plank",)),
        (("crunch", "crunch"), ("crunch",)),
        (("dead bug", "dead bug"), ("dead bug",)),
        (("pallof", "pallof"), ("pallof",)),
        (("woodchop", "wood chop"), ("wood chop", "woodchop")),
    )
    for source_terms, targets in required_patterns:
        if any(source_term in name_norm for source_term in source_terms) and not any(target in title_norm for target in targets):
            return 0
    french_press_extension = "french press" in name_norm and any(term in title_norm for term in ("triceps extension", "tricep extension", "skull crusher", "skullcrusher"))
    if "press" in name_norm and "press" not in title_words and not ("skull crusher" in title_norm or "skullcrusher" in title_norm or french_press_extension):
        return 0
    if "pullover" in name_norm and "pullover" not in title_norm and "pull over" not in title_norm:
        return 0
    if any(term in name_norm for term in ("frances", "french press")) and not any(term in title_norm for term in ("french press", "skull crusher", "skullcrusher", "triceps extension", "lying triceps")):
        return 0
    if "assisted" in name_norm and not any(term in title_norm for term in ("assisted", "banded", "band assisted")):
        return 0
    if "mancuerna" in name_norm and not any(term in title_norm for term in ("dumbbell", "dumbell")):
        return 0
    if "polea" in name_norm and "cable" not in title_words and "pulley" not in title_words:
        return 0
    if "maquina" in name_norm and "machine" not in title_words and "pec deck" not in title_norm and "leg press" not in title_norm:
        return 0
    if "barra" in name_norm and not any(term in title_norm for term in ("barbell", " ez bar", "with bar", "barbell")):
        return 0
    equipment_norm = normalize(equipment)
    if "mancuerna" in equipment_norm and not any(term in title_norm for term in ("dumbbell", "dumbell")):
        return 0
    if "polea" in equipment_norm and not any(term in title_words for term in ("cable", "pulley", "pulldown")):
        return 0
    if "maquina" in equipment_norm and not any(term in title_words for term in ("machine", "pec", "deck")):
        if "leg press" not in title_norm and "hack squat" not in title_norm:
            return 0
    matched = sum(
        1 for word in exercise_words
        if word in title_words or bool(ALIASES.get(word, set()) & title_words)
    )
    overlap = matched / len(exercise_words)
    quality = normalize(title)
    if any(term in quality for term in ("3d", "animation", "animated")):
        overlap += 0.25
    if any(term in quality for term in ("proper form", "correct form", "tutorial", "how to")):
        overlap += 0.2
    return overlap


def search_candidates(name: str, search_name: str | None = None, equipment: str = "") -> list[tuple[float, str, str]]:
    search_name = search_name or name
    queries = [
        f'"{search_name}" exercise 3D animation demonstration',
        f'"{search_name}" proper form technique demonstration',
    ]
    # A few exercise names are commonly phrased differently in video titles.
    queries.extend(SEARCH_FALLBACKS.get(next((key for key, value in SEARCH_NAMES.items() if value == search_name), ""), ()))
    candidates = {}
    for query in queries:
        url = "https://www.youtube.com/results?search_query=" + quote_plus(query)
        page = ""
        last_error = None
        for attempt in range(2):
            try:
                status, body = get(url)
                if status != 200:
                    raise RuntimeError(f"YouTube search returned HTTP {status}")
                page = body.decode("utf-8", errors="replace")
                data = initial_data(page)
                break
            except (URLError, TimeoutError, ValueError, RuntimeError) as exc:
                last_error = exc
                time.sleep(0.6 + attempt * 0.7)
        else:
            raise RuntimeError(f"YouTube search failed for {name}: {last_error}")
        for video_id, title in extract_video_renderers(data):
            score = score_title(search_name, title, equipment)
            if score >= 0.35:
                candidates[video_id] = max(score, candidates.get(video_id, (0, ""))[0]), title
        time.sleep(0.35)
    return sorted(((score, video_id, title) for video_id, (score, title) in candidates.items()), reverse=True)


def verify_oembed(video_id: str) -> bool:
    url = f"https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={video_id}&format=json"
    status, body = get(url)
    if status != 200:
        return False
    try:
        metadata = json.loads(body)
    except json.JSONDecodeError:
        return False
    return bool(metadata.get("title") and metadata.get("author_name"))


def insert_video_id(block: str, video_id: str) -> str:
    # Preserve the source's object style (unquoted or JSON-quoted keys).
    field = f'videoId: "{video_id}"' if re.search(r"\bid\s*:", block) else f'"videoId": "{video_id}"'
    return block[:-1].rstrip() + ", " + field + "}"


def main() -> int:
    source = SOURCE.read_text(encoding="utf-8")
    exercises = exercise_objects(source)
    if not exercises:
        print(f"No exercise records found in {SOURCE}", file=sys.stderr)
        return 2
    print(f"Found {len(exercises)} exercise records in {SOURCE.relative_to(ROOT)}")

    verified: dict[str, tuple[str, str]] = {}
    used_ids: set[str] = set(re.findall(r"(?:\"videoId\"|'videoId'|videoId)\s*:\s*['\"]([A-Za-z0-9_-]{11})['\"]", source))
    failures = []
    for index, (exercise_id, name, equipment, _start, _end, has_video) in enumerate(exercises, 1):
        if has_video:
            print(f"[{index}/{len(exercises)}] PRESERVED {name} (existing ID)")
            continue
        try:
            candidates = search_candidates(name, SEARCH_NAMES.get(exercise_id, name), equipment)
            selected = None
            for _score, video_id, title in candidates:
                if video_id not in used_ids and verify_oembed(video_id):
                    selected = (video_id, title)
                    break
            if selected:
                verified[exercise_id] = selected
                used_ids.add(selected[0])
                print(f"[{index}/{len(exercises)}] VERIFIED {name} -> {selected[1]} ({selected[0]})")
            else:
                failures.append((exercise_id, name, "no relevant public video passed oEmbed"))
                print(f"[{index}/{len(exercises)}] NOT VERIFIED {name}")
        except (URLError, TimeoutError, ValueError, RuntimeError) as exc:
            failures.append((exercise_id, name, str(exc)))
            print(f"[{index}/{len(exercises)}] ERROR {name}: {exc}")

    if failures:
        print(f"\n{len(failures)} exercises did not have a candidate verified via oEmbed:", file=sys.stderr)
        for exercise_id, name, reason in failures:
            print(f"  {exercise_id} | {name} | {reason}", file=sys.stderr)

    # Apply edits from the end of the file so offsets remain stable.
    updated = source
    for exercise_id, name, equipment, start, end, _has_video in sorted(exercises, key=lambda x: x[3], reverse=True):
        if exercise_id not in verified:
            continue
        block = updated[start:end]
        video_id, _title = verified[exercise_id]
        block = re.sub(r",?\s*(?:\"videoId\"|'videoId'|videoId)\s*:\s*['\"][^'\"]*['\"]", "", block)
        updated = updated[:start] + insert_video_id(block, video_id) + updated[end:]
    if verified:
        SOURCE.write_text(updated, encoding="utf-8")
    print(f"\nSaved {len(verified)} verified video IDs to {SOURCE}")
    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
