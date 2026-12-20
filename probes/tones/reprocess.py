"""Записи тонов ученика заново, тем же кодом, что на странице, после очистки звука."""
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))
import worker as w

w.models["pinyin"] = w.ToneZipformer()
log = [r for r in json.loads((w.REC / "log.json").read_text(encoding="utf-8")) if r["cmd"] == "tone"]
stats = {}
orig = w.speaker
w.speaker = lambda s: stats.setdefault(s, orig(s))  # голос считается один раз
out, old, new = [], Counter(), Counter()
for r in log:
    q = w.do_tone({"path": str(w.REC / r["file"]), "session": r["session"], "ref": r["ref"]})
    old.update(s.get("verdict", "не расслышан") for s in r["result"]["syls"])
    new.update([q["error"]] if "error" in q else [s.get("verdict", "не расслышан") for s in q["syls"]])
    out.append({"item": r["item"], "file": r["file"], "syls": q.get("syls"), "error": q.get("error")})
(w.REC / "tones-reprocessed.json").write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
print("голос ученика", list(stats.values())[0])
print("было", dict(old), "\nстало", dict(new))
for k in ("слог", "слово"):
    for judge in ("высота", "пиньинь"):
        m = {t: Counter() for t in (1, 2, 3, 4)}
        for o in out:
            for s in o["syls"] or []:
                if (len(o["syls"]) == 1) != (k == "слог") or s["want"] == 5 or "error" in s:
                    continue
                h = int(max(s["proba"], key=s["proba"].get)) if judge == "высота" else s["second"]
                m[s["want"]][h] += 1
        n = sum(sum(c.values()) - c[None] for c in m.values())
        print(k, judge, f"совпало {sum(m[t][t] for t in m)} из {n}", {t: dict(c) for t, c in m.items()})
for o in out:
    print(o["item"], o["error"] or " | ".join(f"{s['syl']} {s.get('verdict') or s['error']} в={max(s['proba'], key=s['proba'].get) if 'proba' in s else '-'} п={s.get('second')} {s['span']}" for s in o["syls"]))
