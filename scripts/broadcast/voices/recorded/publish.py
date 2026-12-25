"""Puts the best clip of every line in the game.

usage: publish.py report.json clips_dir public/broadcast/booth television,radio

Reads the report cut.py wrote. Of several good clips of one line, the one closest to the
announcer's usual pitch wins, so that he sounds like one man from call to call.
"""
import collections, json, os, re, shutil, statistics, sys


def key_of(text):
    """The same rule as `keyOf` in booth/recorded/library.ts."""
    return re.sub(r"[^a-z0-9']+", " ", text.lower().replace("’", "'")).strip()


# Lines that name a player, a team, a city, a spot in the order, a score or where a ball went. No
# game needs more than a few of them, so they are not all saved on a device.
NAMING = re.compile(r"^((here's|here comes) [\w']+|[\w']+ is next|(that's a base hit|base hit|a single|double|a two base hit) for [\w']+|home run [\w']+|the throw gets [\w']+ at first|(?!everybody|nobody)[\w']+ (is on with a (base hit|single)|is aboard|goes down on strikes|strikes out|is out on strikes|is retired)|the .+ (lead it|win it|are coming to bat)|it's baseball in .+|here's the batting order for the (?!visitors|home team).+|(leading off|batting \w+) the .+|with (one out|two outs) that brings up the .+|(one|two|three|four|five|six|seven|eight|nine|ten) to (nothing|one|two|three|four|five|six|seven|eight|nine)|.+ (to (left|right|center) field|to (left|right) center))$")

# The same goes for a great catch, for the commercials, and for the talk while a close pitch is shown again in 3D.
PHRASES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../../packages/broadcast/src/booth/writer/phrases")


def rare_lines():
    """The words, as `key_of` writes them, that a game hears only a few of besides the names."""
    pitches, plays = (open(f"{PHRASES}/{f}.ts").read() for f in ("closePitches", "greatPlays"))
    # What he says while a fielder is still running is heard in every game.
    plays = plays[plays.index("export const GREAT_PLAY:"):]
    # A game has two of the joke commercials, if that.
    ads = open(f"{PHRASES}/commercials.ts").read()
    ads = ads[ads.index("export const COMMERCIALS"):]
    said = re.findall(r'"((?:[^"\\]|\\.)*)"', pitches + plays + ads)
    return {key_of(s) for q in said for s in [re.sub(r"\{\w+\}", "", q)] if " " in s}


def main():
    report, clips, out, styles = json.load(open(sys.argv[1])), *sys.argv[2:5]
    good = [r for r in report if "bad" not in r]
    usual = {(s, loud): statistics.median([r["pitch"][0] for r in good if r["speaker"] == s and
             r["text"].endswith("!") == loud and r["pitch"][0]] or [150])
             for s in ("play_by_play", "color") for loud in (True, False)}
    takes = collections.defaultdict(list)
    for r in good:
        if r["text"].rstrip()[-1] in ".!?…\"”": takes[r["speaker"], key_of(r["text"])].append(r)
    manifest = {"styles": styles.split(","), "clips": {"play_by_play": {}, "color": {}}}
    if not takes: sys.exit("No good clips in the report. The game keeps the ones it has.")
    # Built beside the real folder, so a failure half way leaves the game as it was.
    new = out.rstrip("/") + ".new"
    shutil.rmtree(new, ignore_errors=True); os.makedirs(new); size = seconds = 0
    for (speaker, key), rows in sorted(takes.items()):
        # A clip whose pitch could not be measured is mostly whispered or breathy.
        best = min(rows, key=lambda r: abs(r["pitch"][0] - usual[speaker, r["text"].endswith("!")]))
        manifest["clips"][speaker][key] = best["file"]
        shutil.copy(f"{clips}/{best['file']}.mp3", new); size += best["bytes"]; seconds += best["seconds"]
    said = manifest["clips"]["play_by_play"]
    # In a batting order a player is only a surname, which looks like any other word.
    surnames = {k.split()[0 if k.split()[1] == "is" else -1] for k in said if re.match(r"(here's|here comes) [\w']+$|[\w']+ is (next|aboard)$", k)}
    rare = rare_lines()
    manifest["names"] = sorted({f for k, f in said.items() if NAMING.match(k) or k in surnames} |
                               {f for c in manifest["clips"].values() for k, f in c.items() if k in rare})
    json.dump(manifest, open(f"{new}/manifest.json", "w"), indent=0, sort_keys=True)
    shutil.rmtree(out, ignore_errors=True); os.replace(new, out)
    print(f"{len(takes)} lines, {size / 1e6:.2f} MB, {seconds / 60:.1f} minutes, usual pitch {usual}")


if __name__ == "__main__":
    main()
