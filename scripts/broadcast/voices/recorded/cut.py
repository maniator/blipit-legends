"""Cuts performed takes into one clip per line, and refuses any that are not what was asked for.

usage: cut.py takes.json out_dir models_dir [--report report.json]

`takes.json` is the script perform.py read. Every line of a take is found again by its words
(speech recognition with timestamps), cut in the silence around it, and heard a second time on
its own. Clips with wrong words or a pitch the announcer does not have are left out and listed
in the report, to be performed again with another seed.
"""
import difflib, hashlib, json, os, re, subprocess, sys, tempfile
import librosa, numpy as np, parselmouth, sherpa_onnx, soundfile as sf
from parselmouth.praat import call

RATE = 24000
SPEAKERS = {"0": "play_by_play", "1": "color"}
# Median and top pitch in Hz, for calm lines and for big calls. Above these they are somebody else.
CEILING = {"play_by_play": ((212, 268), (275, 345)), "color": ((290, 400), (300, 420))}
GROWL = 75
DIGITS = "oh one two three four five six seven eight nine ten eleven twelve".split()
ORDINALS = "- first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth".split()
FACTS = {*DIGITS, *ORDINALS, "top", "bottom", "middle", "end", "left", "right", "center", "corners", "loaded",
         "no", "not", "nobody", "nothing", "never", "in", "out", "outs", "safe", "tied", "ball", "strike", "foul"}
SAME = {"homerun": "home run", "ok": "okay", "0h": "oh", "whoo": "woo", "o": "oh", "zero": "oh", "alright": "all right"}


ALIKE = {"owen won": "oh and one", "owen one": "oh and one", "for shung": "for xiong", "owing to": "oh and two", "send foul": "sent foul",
         "scent foul": "sent foul", "outta": "out of", "missus": "misses",
         "o1": "oh one", "o2": "oh two",
         "comes wynn": "comes nguyen", "right is ": "wright is ", "here's zealus": "here's ellis",
         "it's baseball and ": "it's baseball in ", "in series": "in ceres", "alan is": "allen is",
         "a board": "aboard", "bass hit": "base hit", "cruises aboard": "cruz is aboard",
         "for cruise": "for cruz", "home run call": "home run cole", "run cruise": "run cruz", "run win": "run nguyen",
         "run shiong": "run xiong", "for jiang": "for xiong", "for newin": "for nguyen", "hit for right": "hit for wright", "belle is": "bell is", "alan strikes": "allen strikes"}


def words_of(text):
    text = re.sub(r"[-–—]", " ", text.lower().replace("’", "'"))
    for heard, meant in ALIKE.items(): text = re.sub(r"\b" + re.escape(heard), meant, text)
    out = []
    for w in re.findall(r"[a-z0-9']+", text):
        w = w.strip("'")
        if w.isdigit(): w = DIGITS[int(w)] if int(w) < 13 else " ".join(DIGITS[int(d)] for d in w)
        elif re.fullmatch(r"\d+(st|nd|rd|th)", w) and 0 < int(w[:-2]) < 13: w = ORDINALS[int(w[:-2])]
        out += SAME.get(w, w).split()
    return out


def facts_of(words):
    """The words a line cannot get wrong: "fifth" for "sixth" looks nearly right, and is false."""
    return [w for w in " ".join(words).replace("ten", "one oh").split() if w in FACTS or w.endswith("n't")]


def framed(wanted, heard):
    """The first and the last word are there, with nothing of the lines around them."""
    like = lambda a, b: difflib.SequenceMatcher(None, a, b).ratio() >= .5
    ends = lambda words: ("".join(words[:2]), "".join(words[-2:]))
    if not heard: return False
    whole = all(like(a, b) for a, b in zip(ends(wanted), ends(heard)))
    return whole and like(wanted[0][:3], heard[0][:3]) and like(wanted[-1][-3:], heard[-1][-3:])


def agrees(text, heard):
    wanted, heard = words_of(text), heard.split()
    return facts_of(wanted) == facts_of(heard) and (framed(wanted, heard) or same_count(text, " ".join(heard)))


NAMED = re.compile(r"^(?:here's|here comes|that's a base hit for|a single for|home run|double for|a two base hit for|the throw gets|the|it's baseball in) (.+?)(?: (?:lead it|win it|are coming to bat|at first))?$"
                   r"|^(\S+) (?:is next|is on with a base hit|is aboard|goes down on strikes|strikes out|is out on strikes|is retired)$")


CALL = re.compile(r"^(That's a base hit for|A single for|Home run,|Double for|A two-base hit for|The throw gets) [A-Z]|^[A-Z][\w']+ (is on with|is aboard|goes down on|strikes out|is out on|is retired)")


def names_of(texts):
    """Every word of a team, city or player in these lines."""
    found = [NAMED.match(" ".join(words_of(text))) for text in texts]
    return {word for m in found if m for word in (m[1] or m[2]).split()} - FACTS


def mistaken(text, heard, names):
    """"Houston" for "Boston" looks nearly right too, and is another team's city."""
    return bool(names_of([text]) and (set(heard.split()) - set(words_of(text))) & names)


def garbled(text, heard):
    """In a long line a name may be mumbled and most of the words still right."""
    said, wanted = NAMED.match(heard), NAMED.match(" ".join(words_of(text)))
    if not wanted: return False
    if not said: return True
    said, wanted = (m[1] or m[2] for m in (said, wanted))
    # "Nellis" for "Ellis" has the end of the line before it still in it.
    if said != wanted and said[1:].endswith(wanted[1:]) and len(said) > len(wanted): return True
    return difflib.SequenceMatcher(None, wanted.replace(" ", ""), said.replace(" ", "")).ratio() < .75


def same_count(text, heard):
    """"Two-oh" is as good as "two and oh"."""
    said, wanted = ([w for w in words if w != "and"] for words in (heard.split(), words_of(text)))
    return said == wanted and len(said) == 2 and set(said) <= {"oh", *DIGITS[1:4]}


class Ear:
    def __init__(self, models):
        p = os.path.join(models, "pk")
        self.r = sherpa_onnx.OfflineRecognizer.from_transducer(
            encoder=f"{p}/encoder.int8.onnx", decoder=f"{p}/decoder.int8.onnx",
            joiner=f"{p}/joiner.int8.onnx", tokens=f"{p}/tokens.txt",
            num_threads=int(os.environ.get("EAR_THREADS", 2)), model_type="nemo_transducer")

    def hear(self, y, sr):
        """Words with the time each one starts."""
        y = librosa.resample(y, orig_sr=sr, target_sr=16000)
        s = self.r.create_stream(); s.accept_waveform(16000, np.pad(y, 4000)); self.r.decode_stream(s)
        raw = []
        for t, at in zip(s.result.tokens, s.result.timestamps):
            if t.startswith((" ", "▁")) or not raw: raw.append([t.strip(" ▁"), at - .25])
            else: raw[-1][0] += t
        return [(w, at) for text, at in raw for w in words_of(text)]


def level(y, sr):
    hop = sr // 100
    n = len(y) // hop
    return 20 * np.log10(np.sqrt((y[:n * hop].reshape(n, hop) ** 2).mean(1)) + 1e-6)


def starts(lines, heard):
    """When each line's first and last words were heard; None if the line cannot be found."""
    asked = [(w, i) for i, l in enumerate(lines) for w in words_of(l)]
    match = difflib.SequenceMatcher(None, [w for w, _ in asked], [w for w, _ in heard], autojunk=False)
    at = {a + k: b + k for a, b, n in match.get_matching_blocks() for k in range(n)}
    out = []
    for i in range(len(lines)):
        mine = [at[k] for k, (_, line) in enumerate(asked) if line == i and k in at]
        out.append((heard[min(mine)][1], heard[max(mine)][1], min(mine), max(mine)) if mine else None)
    return out


def pauses(db, last, first):
    """Places to cut between a line's last word and the next line's first, best guess first.

    Both are the times those words begin, in seconds; the answer is in hundredths.
    """
    a, b = max(0, int(last * 100) + 10), min(len(db), int(first * 100) + 15)
    if b - a < 3: return [max(0, (a + b) // 2)]
    part = np.convolve(np.pad(db[a:b], 1, mode="edge"), np.ones(3) / 3, "valid")
    quiet = part < max(part.min() + 5, -56)
    runs, begin = [], None
    for i, q in enumerate([*quiet, False]):
        if q and begin is None: begin = i
        if not q and begin is not None: runs.append((begin, i)); begin = None
    # A short silence may only be a stopped consonant, so it counts less than a pause for breath.
    runs.sort(key=lambda r: r[0] - r[1])
    pause = [a + (p + q) // 2 for p, q in runs if q - p >= 11]
    # Lines run together part at the dip where the next one starts.
    near = max(0, len(part) - 35); dip = a + near + int(part[near:max(near + 3, len(part) - 9)].argmin())
    low = [a + k for k in range(1, len(part) - 1) if part[k] <= part[k - 1] and part[k] < part[k + 1]]
    return list(dict.fromkeys([*pause, dip, *sorted(low, key=lambda k: db[k])[:3]]))


def clean(db, at, first):
    """Whether a cut here leaves both lines whole. Lines that run together have no silence to cut
    in: the word before the cut stops short, and the listener hears it."""
    near = db[max(0, at - 100):at + 100].max()
    if db[max(0, at - 1):at + 2].mean() > max(near - 24, -50): return False
    # Sound between the cut and the next line is the rest of the last word.
    return int((db[at:max(at, int(first * 100) - 10)] > near - 24).sum()) <= 6


def ends_well(y, sr):
    """A finished clip fades out by itself. One that is loud until its last moment was cut off."""
    db = level(y, sr)
    # `tidy` fades the last four hundredths, so look just before those.
    return bool(len(db) > 12 and db[-6:-4].mean() < db.max() - 20)


def pitch(y, sr):
    y = librosa.resample(y, orig_sr=sr, target_sr=16000)
    f0, v, _ = librosa.pyin(y, fmin=60, fmax=600, sr=16000, frame_length=1024, hop_length=160)
    z = f0[v]
    return (float(np.median(z)), float(np.percentile(z, 90))) if len(z) > 4 else (0., 0.)


def settle(y, sr, median, top, limit):
    """Bring a line that got carried away back into the announcer's range. Its timing and its rise
    and fall stay; only a small step sounds natural, so None if it is further off than that."""
    target = min(median, .93 * limit[0])
    if target / median < .78: return None
    squeeze = float(np.clip(np.log(.93 * limit[1] / target) / np.log(max(top / median, 1.01)), .55, .9))
    shaped = call(parselmouth.Sound(y.astype(float), sr), "To Manipulation", .01, 70, 600)
    tier = call(shaped, "Extract pitch tier")
    call(tier, "Formula", f"{target} * (self / {median}) ^ {squeeze}")
    call([tier, shaped], "Replace pitch tier")
    return call(shaped, "Get resynthesis (overlap-add)").values[0].astype("float32")


def without_scrap(db):
    """Where a clip should end, if the start of the next line is still on it: a short sound at the
    very edge, with silence between it and the rest."""
    on = (db > db.max() - 34)[::-1]
    if not on[:4].any(): return len(db)
    first = int(on[:4].argmax()); end = first + int((~on[first:]).argmax())
    quiet = int(on[end:].argmax()) if on[end:].any() else 0
    return len(db) - end - quiet // 2 if 0 < end - first <= 18 and quiet >= 4 else len(db)


def tidy(y, sr):
    """Trim to the speech, leave a natural edge, and bring calm and big calls to steady levels."""
    y = y[:without_scrap(level(y, sr)) * sr // 100]
    db = level(y, sr); loud = np.where(db > max(db.max() - 38, -52))[0]
    if not len(loud): return None, y
    a = max(0, loud[0] * sr // 100 - sr * 3 // 100); b = min(len(y), (loud[-1] + 1) * sr // 100 + sr // 10)
    y = y[a:b].copy()
    f = sr // 100; y[:f] *= np.linspace(0, 1, f); y[-4 * f:] *= np.linspace(1, 0, 4 * f)
    d = level(y, sr); speech = d[d > d.max() - 20]
    now = 10 * np.log10((10 ** (speech / 10)).mean())
    return now, y


def encode(y, sr, folder):
    with tempfile.TemporaryDirectory() as t:
        sf.write(f"{t}/a.wav", y, sr)
        subprocess.run(["ffmpeg", "-v", "error", "-i", f"{t}/a.wav", "-ac", "1", "-ar", str(RATE), "-b:a",
                        "40k", "-map_metadata", "-1", "-fflags", "+bitexact", f"{t}/a.mp3"], check=True)
        data = open(f"{t}/a.mp3", "rb").read()
    name = hashlib.sha256(data).hexdigest()[:12]
    open(f"{folder}/{name}.mp3", "wb").write(data)
    return name, len(data)


def save(rows, report):
    if not report: return
    json.dump(rows, open(f"{report}.new", "w"), indent=1); os.replace(f"{report}.new", report)


def main():
    takes, folder, models = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
    report = sys.argv[sys.argv.index("--report") + 1] if "--report" in sys.argv else None
    os.makedirs(folder, exist_ok=True); ear = Ear(models)
    # Takes already in the report were cut before.
    done = json.load(open(report)) if report and os.path.exists(report) else []
    cut = {row["take"] for row in done}
    # Every name ever asked for, so that a few lines done again are still told from all the others.
    lines = [text for take in takes for _, text in take["lines"]] + [row["text"] for row in done]
    names = names_of(t for t in lines if CALL.search(t) or re.search(r"^(Here's|Here comes) [A-Z]|is next|lead it|win it|to bat|baseball in", t))
    # The rules may have become stricter since.
    for row in done:
        if "bad" in row: continue
        if not agrees(row["text"], row["heard"]) or mistaken(row["text"], row["heard"], names): row["bad"] = "facts"
        elif CALL.search(row["text"]) and garbled(row["text"], row["heard"]): row["bad"] = "name"
        elif not row["pitch"][0]: row["bad"] = "pitch"
        else:
            if "whole" not in row: row["whole"] = ends_well(*sf.read(f"{folder}/{row['file']}.mp3", dtype="float32"))
            if not row["whole"]: row["bad"] = "cut off"
    for take in takes:
        if not os.path.exists(take["out"]) or os.path.basename(take["out"]) in cut: continue
        y, sr = sf.read(take["out"], dtype="float32"); db = level(y, sr); heard = ear.hear(y, sr)
        lines = [t for _, t in take["lines"]]; found = starts(lines, heard)
        for i, (who, text) in enumerate(take["lines"]):
            row = dict(take=os.path.basename(take["out"]), speaker=SPEAKERS[who], text=text); done.append(row)
            if not found[i]: row["bad"] = "not heard"; continue
            first, last, ia, ib = found[i]
            before = next((f for f in reversed(found[:i]) if f), None)
            after = next((f for f in found[i + 1:] if f), None)
            want = " ".join(words_of(text)); best = None
            opens = [k for k in pauses(db, before[1], first) if clean(db, k, first)][:4] if before else [0]
            closes = [k for k in pauses(db, last, after[0]) if clean(db, k, after[0])][:4] if after else [len(db)]
            if not opens or not closes: row["bad"] = "cut off"; continue
            for a in opens:
                for b in closes:
                    if b - a < 15 or (best and best[0] > .97): continue
                    now, clip = tidy(y[a * sr // 100:b * sr // 100], sr)
                    if now is None: continue
                    back = " ".join(words_of(" ".join(w for w, _ in ear.hear(clip, sr))))
                    same = difflib.SequenceMatcher(None, want.replace(" ", ""), back.replace(" ", "")).ratio()
                    # Both have to be right. A higher score with a wrong number loses.
                    if not agrees(text, back): same *= .85
                    if not best or same > best[0]: best = (same, back, now, clip)
            if not best: row["bad"] = "not heard"; continue
            same, row["heard"], now, clip = best; row["match"] = round(same, 2)
            limit = CEILING[row["speaker"]][text.endswith("!")]
            high = lambda p: p[0] > limit[0] or p[1] > limit[1]
            tone = pitch(clip, sr)
            if row["match"] >= .88 and high(tone):
                calmer = settle(clip, sr, *tone, limit)
                again = " ".join(words_of(" ".join(w for w, _ in ear.hear(calmer, sr)))) if calmer is not None else ""
                if again == row["heard"] and not high(pitch(calmer, sr)):
                    clip, row["lowered_from"] = calmer, round(tone[0]); tone = pitch(clip, sr)
            row["pitch"] = [round(p) for p in tone]; row["seconds"] = round(len(clip) / sr, 2)
            row["whole"] = ends_well(clip, sr)
            row["rate"] = round(len(text) / row["seconds"], 1)
            if row["match"] < .88 and not same_count(text, row["heard"]): row["bad"] = "words"
            elif not agrees(text, row["heard"]) or mistaken(text, row["heard"], names): row["bad"] = "facts"
            elif CALL.search(text) and garbled(text, row["heard"]): row["bad"] = "name"
            # No measurable pitch means a whisper or a breath, and next to none a growl.
            elif high(tone) or tone[0] < GROWL: row["bad"] = "pitch"
            elif not row["whole"]: row["bad"] = "cut off"
            elif row["rate"] < 5 and len(text) > 14: row["bad"] = "slow"
            goal = -18 if text.endswith("!") else -20.5
            gain = min(10 ** ((goal - now) / 20), .95 / max(1e-4, np.abs(clip).max()))
            row["file"], row["bytes"] = encode(clip * gain, sr, folder)
        print(take["out"], sum("bad" not in r for r in done), "good of", len(done), flush=True)
        save(done, report)
    save(done, report)


if __name__ == "__main__":
    main()
