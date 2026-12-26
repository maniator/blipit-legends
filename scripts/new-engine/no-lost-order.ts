/*
 * Plays whole games on the new engine with a manager who gives orders all the time, and fails if
 * any order got lost. About four games a second on one core, so split a long run:
 *
 *   npx esbuild scripts/new-engine/no-lost-order.ts --bundle --platform=node \
 *     '--define:import.meta.env={}' --outfile=node_modules/.cache/no-lost-order.cjs
 *   node node_modules/.cache/no-lost-order.cjs 1 2500
 */
import { playRestlessly } from "@test/helpers/restlessManager";

const [first, last] = process.argv.slice(2).map(Number);
const lost: string[] = [];
let orders = 0;
for (let seed = first; seed <= last; seed++) orders += playRestlessly(seed, lost);

console.log(`games ${first} to ${last}: ${orders} orders, ${lost.length} lost`);
for (const line of lost.slice(0, 20)) console.log(line);
process.exitCode = lost.length > 0 ? 1 : 0;
