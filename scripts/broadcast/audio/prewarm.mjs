/** node prewarm.mjs <tools> <cache> <shard> <shards> — renders one share of the sung syllables. */
import { createSpeaker } from "./kokoro.mjs";
import { SONG_LINES } from "./song.mjs";

const [tools, cache, shard, shards] = process.argv.slice(2);
const speak = await createSpeaker(tools, cache);
for (const [i, line] of SONG_LINES.entries()) {
  if (i % Number(shards) === Number(shard)) await speak(...line);
}
