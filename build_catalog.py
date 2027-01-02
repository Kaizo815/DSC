"""Build the public, versioned catalog from an allow-listed item export.

data.js is the immutable July 2026 archive (IDs, links, artwork, translations).
Only snapshot.js changes for routine content updates. Never pass a game login
response to this script. It accepts a list of public item definitions only.
"""
import argparse
import hashlib
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
PREFIX = "window.DSC_DATA = "
SCHEMA = 1
ALIASES = {
    "specialresourceproducer9010": "Food", "specialresourceproducer12007": "Map",
    "specialresourceproducer12009": "Raw Marble", "specialresourceproducer12010": "Marble Key",
    "specialresourceproducer14048": "Bomb", "specialresourceproducer14049": "Dynamite",
    "giantmountain": "Giant Mountain", "iceage": "Ice Age", "music": "music",
    "membership": "membership",
}
# The partial art for these IDs is already in game_forms, outside the July table.
ARCHIVE = {
    2090: ("Glacius the Ancient", "glacius-the-ancient", "1"),
    141022: ("Portugal Dragon", "portugal-dragon", "14"),
    990002: ("Corrupt Skull Dragon", "corrupt-skull-dragon", "14"),
    990003: ("Corrupt Darkwing Dragon", "corrupt-darkwing-dragon", "4"),
    990004: ("Corrupt Paper Lantern Dragon", "corrupt-paper-lantern-dragon", "4"),
    990005: ("Corrupt Vinecrawler Dragon", "corrupt-vinecrawler-dragon", "4"),
    990006: ("Corrupt Artifact Dragon", "corrupt-artifact-dragon", "4"),
    990007: ("Corrupt Stalwart Dragon", "corrupt-stalwart-dragon", "4"),
}
# Editorial translations, keyed by game ID. Use the original name if unknown.
ZH = {
    137005: "水晶威仪龙", 141011: "属音龙", 141012: "小六度龙", 141013: "下中音龙",
    141014: "小七度龙", 141015: "导音龙", 141022: "葡萄牙龙",
    141039: "莫扎特龙", 141040: "贝多芬龙", 141041: "巴赫龙", 141042: "维瓦尔第龙",
    141043: "柴可夫斯基龙", 141044: "古典时期龙", 141045: "巴洛克时期龙",
    141046: "文艺复兴龙", 141047: "浪漫时期龙", 141048: "低保真音乐龙",
    141049: "回响贝斯龙", 141050: "电子舞曲龙", 141051: "打碟龙", 141052: "爵士乐龙",
    141053: "布鲁斯龙", 141054: "乡村音乐龙", 141055: "雷鬼龙", 141056: "华丽摇滚龙",
    141057: "重金属龙", 141058: "流行乐龙", 141059: "嘻哈龙", 141060: "朋克摇滚龙",
    141063: "焰南瓜龙", 141064: "幽灵木龙", 141065: "沙漠商队龙", 141066: "骆驼龙",
    141067: "沙漠游牧龙", 141068: "秃鹫龙", 141069: "陵墓守卫龙", 141070: "生命之符龙",
    141071: "石棺龙", 141072: "金字塔探险龙", 141073: "仙人掌果龙", 141074: "金琥龙",
    141075: "巨人柱龙", 141076: "刺棒仙人掌龙", 141077: "沙丘龙", 141078: "沙虫龙",
    141079: "东云龙", 141080: "耳廓狐龙", 141081: "尼罗草龙", 141082: "榕树龙",
    141083: "幽闭恐惧龙", 141084: "蜘蛛恐惧龙", 141085: "黑暗恐惧龙", 141086: "恐医龙",
    141087: "假面龙", 141088: "丑角龙", 141089: "华尔兹龙", 141090: "黑礼服龙",
    141091: "惊吓龙", 141092: "诡异龙", 141093: "弹跳龙", 141094: "彩绘骷髅龙",
    141095: "奇幻彩兽龙", 141096: "墨西哥乐手龙", 141097: "骷髅夫人龙", 141098: "万寿菊龙",
    141099: "爬虫龙", 142000: "蛾翼龙", 142001: "骨爪龙", 142002: "守墓龙",
    142003: "血月龙", 142004: "腐朽龙", 142005: "渡渡鸟龙", 142006: "大地懒龙",
    142007: "袋狮龙", 142008: "利维坦鲸龙", 142009: "提塔利克鱼龙", 142010: "怪诞虫龙",
    142011: "奇虾龙", 142012: "直角石龙", 142013: "邓氏鱼龙", 142014: "剑龙",
    142015: "棘龙", 142016: "双冠龙", 142017: "迅猛龙", 142018: "霸王龙",
    142019: "甲龙", 142020: "副栉龙", 142021: "戟龙", 142022: "圣诞柴薪龙",
    142023: "无花果布丁龙", 142024: "肉豆蔻龙", 142025: "圣诞龙", 142026: "飞奔驯鹿龙",
    142027: "舞者驯鹿龙", 142028: "雌狐驯鹿龙", 142029: "雷霆驯鹿龙", 142030: "闪电驯鹿龙",
    142031: "橡树王龙", 142032: "冬青王龙", 142033: "月兔龙", 142034: "新圣诞老人龙",
    142035: "圣诞小精灵龙", 142036: "圣诞雪橇龙", 142037: "圣诞礼袋龙", 142038: "平衡龙",
    142039: "孟加拉烟火龙", 142040: "罗马烛光龙", 142041: "烟雾弹龙", 142042: "倒计时龙",
    142043: "霜花龙", 142044: "欢乐邮差龙", 142045: "颂歌龙", 142046: "雪景球龙",
    142047: "圣诞天使龙", 142097: "冬日烟花龙",
}


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def read_assignment(path, prefix):
    text = path.read_text(encoding="utf-8-sig").strip()
    if not text.startswith(prefix) or not text.endswith(";"):
        raise ValueError(f"Unrecognized file format: {path.name}")
    return json.loads(text[len(prefix):-1])


def type_names(values):
    if (not isinstance(values, list) or not 1 <= len(values) <= 8 or
            any(not isinstance(t, str) or not re.fullmatch(r"[a-z][a-z0-9_]{0,47}", t) for t in values)
            or len(set(values)) != len(values)):
        raise ValueError("Invalid element set")
    return values


def public_row(item, original, checked):
    ident = item["id"]
    name = item["name"]
    if (type(ident) is not int or not 0 < ident < 100000000 or not isinstance(name, str) or
            not 0 < len(name) <= 96 or re.search(r"[\x00-\x1f<>]", name)):
        raise ValueError("Invalid item ID or name")
    if item["rarity"] not in (1, 2, 3, 4) or item["board"] not in (1, 2):
        raise ValueError(f"Unexpected board or codex rarity for #{ident}")
    if not re.fullmatch(r"unbreedable|(?:common|rare|super|ultra)_\d", item["rank"]):
        raise ValueError(f"Unknown breeding status for #{ident}")
    if any(type(item[k]) is not int or item[k] < 0 for k in ("release", "seconds", "level", "flags", "end")):
        raise ValueError(f"Invalid numeric fields for #{ident}")
    if any(type(item[k]) is not bool for k in ("parent", "exclusive", "unavailable")):
        raise ValueError(f"Malformed breeding flags for #{ident}")
    archive = ARCHIVE.get(ident)
    localized = bool(re.search(r"[\u3400-\u9fff]", name))
    english = original["name"] if original else archive[0] if archive else name
    zh = original["nameZh"] if original else name if localized else ZH.get(ident, name)
    # Older, already catalogued records sometimes have no valid public date.
    row = dict(id=ident, name=english, zh=zh, types=type_names(item["types"]), rarity=item["rarity"],
               seconds=item["seconds"], date=item["release"] if item["release"] <= checked else 0)
    if original:
        row["slug"] = original["forms"]["Baby"].split("/")[-1].split("__")[0]
        if original["source"]:
            row["wiki"] = original["source"].removeprefix("https://dragon-story.fandom.com/wiki/")
    elif archive:
        row.update(slug=archive[1], stages=archive[2])
    if not item["parent"]:
        row["noParent"] = True
    if item["board"] != 1:
        row["board"] = item["board"]
    if item["rank"] != "unbreedable":
        row["rank"] = item["rank"]
        row["flags"] = item["flags"]
        for key in ("level", "exclusive", "end", "unavailable"):
            if item[key]:
                row[key] = item[key]
        if item["rules"]:
            if len(item["rules"]) < 2:
                raise ValueError(f"Incomplete breeding requirement for #{ident}")
            row["rules"] = [p if type(p) is int and p > 0 else type_names(p) for p in item["rules"]]
        if item["exclusive"] and not row.get("rules"):
            raise ValueError(f"Missing special breeding requirement for #{ident}")
    return row


def build(export, previous=None):
    if set(export) != {"checked", "components", "dragons"}:
        raise ValueError("Expected a sanitized item export")
    checked = export["checked"]
    if type(checked) is not int or checked <= 0 or previous and checked < previous["updated"]:
        raise ValueError("Outdated or invalid export")
    archive = read_assignment(HERE / "data.js", "window.DRAGONS = ")
    original = {x["gameId"]: x for x in archive}
    icons = {}
    for d in archive:
        for label, src in zip(d["elements"], d["elementImages"]):
            icons.setdefault(label, src)
    icons["Giant Mountain"] = "game_element_icons/giantmountain.png"
    rows, seen = [], set()
    for item in export["dragons"]:
        ident = item["id"]
        if ident in seen:
            raise ValueError(f"Duplicate item #{ident}")
        seen.add(ident)
        if ident not in original and not 0 < item["release"] <= checked:
            continue
        rows.append(public_row(item, original.get(ident), checked))
    ids = {x["id"] for x in rows}
    expected = set(original)
    if previous:
        expected.update(x["id"] for x in previous["rows"])
    if not expected.issubset(ids):
        raise ValueError("Incomplete export; existing IDs would disappear")
    rows.sort(key=lambda x: (x["name"].casefold(), x["id"]))
    components = {type_names([k])[0]: type_names(v) for k, v in sorted(export["components"].items())}
    if not {"black", "pink", "champion", "zodiac"}.issubset(components):
        raise ValueError("Missing composite definitions")
    keys = {t for x in rows for t in x["types"]}
    for parts in components.values():
        keys.update(parts)
    for row in rows:
        for requirement in row.get("rules", []):
            if type(requirement) is int:
                if requirement not in ids:
                    raise ValueError(f"Unknown parent for #{row['id']}")
            else:
                keys.update(requirement)
    keys = sorted(keys)
    labels = {key: ALIASES.get(key, key.capitalize()) for key in keys}
    payload = dict(schema=SCHEMA, labels=labels, icons={k: icons[k] for k in sorted(icons)},
                   components=components, rows=rows)
    revision = hashlib.sha256(compact(payload).encode()).hexdigest()[:16]
    if previous and revision == previous["revision"]:
        return previous
    return dict(updated=checked, revision=revision, **payload)


def write_snapshot(data, target):
    # A line per ID keeps subsequent Git diffs reviewable.
    header = compact({k: v for k, v in data.items() if k != "rows"})[:-1]
    content = PREFIX + header + ',"rows":[\n' + ",\n".join(map(compact, data["rows"])) + "\n]};\n"
    if target.exists() and target.read_bytes() == content.encode():
        return False
    temp = target.with_suffix(".js.tmp")
    try:
        temp.write_text(content, encoding="utf-8", newline="\n")
        temp.replace(target)
    finally:
        temp.unlink(missing_ok=True)
    return True


def update(export, target=HERE / "snapshot.js"):
    previous = read_assignment(target, PREFIX) if target.exists() else None
    data = build(export, previous)
    return write_snapshot(data, target), data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("export", type=Path, help="Local sanitized public item JSON")
    args = parser.parse_args()
    changed, catalog = update(json.loads(args.export.read_bytes()))
    print("Updated" if changed else "Unchanged", len(catalog["rows"]), catalog["revision"])
