/** node prewarm.mjs <tools> <cache> <shard> <shards> — renders one share of the voice lines. */
import { createSpeaker } from "./kokoro.mjs";
import { SONG_LINES } from "./song.mjs";
import { CROWD_LINES, PA_LINES, UMPIRE_LINES } from "./lines.mjs";

const [tools, cache, shard, shards] = process.argv.slice(2);
const speak = await createSpeaker(tools, cache);
const lines = [
  ...Object.values(UMPIRE_LINES).flat(),
  ...Object.values(PA_LINES),
  ...Object.values(CROWD_LINES).flat(),
  ...SONG_LINES,
];
for (const [i, line] of lines.entries()) {
  if (i % Number(shards) === Number(shard)) await speak(...line);
}
