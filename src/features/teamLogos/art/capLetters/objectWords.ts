import * as birds from "./drawings/birds";
import * as cats from "./drawings/cats";
import * as crowns from "./drawings/crownsAndHelmets";
import * as farm from "./drawings/farmHeads";
import * as furry from "./drawings/furryHeads";
import { carrot } from "./drawings/longFood";
import * as long from "./drawings/longThings";
import { flame, leaf, stormCloud } from "./drawings/nature";
import * as spooky from "./drawings/spookyHeads";
import * as wild from "./drawings/wildHeads";
import * as hats from "./drawings/workHats";
import type { LetterObject } from "./letterObject";
import { asLeftStem, hatOnTop, headOnTop, throughLetter, wingedHeadOnTop } from "./letterObject";
import type { Material } from "./materials";
import * as materials from "./materials";
import * as ballpark from "./objects/ballpark";
import { juggledBalls } from "./objects/juggledBalls";
import * as loops from "./objects/loops";
import * as machines from "./objects/machines";
import * as moving from "./objects/onTheMove";
import { scorpionTail } from "./objects/scorpionTail";
import * as sea from "./objects/sea";
import * as space from "./objects/space";

export interface WordEntry {
  object?: LetterObject;
  material?: Material;
  /** The animal or thing itself is dark, so it keeps to the shades of the cap. */
  dark?: boolean;
}

const OBJECT_ROWS: readonly (readonly [words: string, object: LetterObject])[] = [
  ["fox", headOnTop(furry.fox, { tail: "fluffy" })],
  ["wolf husky hound coyote dog bulldog pup", headOnTop(furry.wolf, { tail: "fluffy" })],
  ["bear cub grizzly", headOnTop(furry.bear)],
  ["otter", headOnTop(furry.otter, { tail: "thin" })],
  ["beaver groundhog badger wolverine", headOnTop(furry.beaver)],
  ["hopper rabbit bunny hare jackrabbit kangaroo", headOnTop(furry.rabbit, { scale: 0.8 })],
  ["monkey ape gorilla chimp", headOnTop(furry.ape, { tail: "thin" })],

  ["tiger bengal", headOnTop(cats.tiger, { tail: "thin" })],
  ["wildcat cougar puma bobcat cat kitten", headOnTop(cats.cat, { tail: "thin" })],
  ["jaguar leopard cheetah", headOnTop(cats.cat, { tail: "thin" })],
  ["lynx", headOnTop(cats.lynx)],
  ["lion", headOnTop(cats.lion, { scale: 0.93 })],

  ["stag buck deer elk", headOnTop(farm.deer, { scale: 0.9 })],
  ["moose caribou", headOnTop(farm.moose, { scale: 0.88 })],
  ["bison buffalo bull ox longhorn", headOnTop(farm.bull)],
  ["mustang stallion horse bronco colt pony", headOnTop(farm.horse, { scale: 0.95, noPaws: true })],
  ["pig hog boar piglet", headOnTop(farm.pig)],

  ["eagle", wingedHeadOnTop(birds.eagle)],
  ["hawk falcon condor cardinal phoenix robin oriole", wingedHeadOnTop(birds.bird)],
  ["gull seagull heron pelican goose duck penguin", wingedHeadOnTop(birds.bird)],
  ["lark bird bluejay sparrow swallow swan chick rooster parrot", wingedHeadOnTop(birds.bird)],
  ["owl", wingedHeadOnTop(birds.owl)],

  ["shark", headOnTop(wild.shark, { scale: 0.9, noPaws: true })],
  [
    "viper cobra python rattler snake rattlesnake copperhead mamba serpent",
    headOnTop(wild.snake, { noPaws: true }),
  ],
  ["bee hornet wasp yellowjacket bumblebee stinger", headOnTop(wild.bee, { scale: 0.92 })],
  ["frog toad", headOnTop(wild.frog)],
  ["octopus kraken squid", headOnTop(wild.octopus, { scale: 0.95, noPaws: true })],

  ["phantom ghost spirit spook specter boo", headOnTop(spooky.ghost, { noPaws: true })],
  ["drone robot bot android droid machine cyborg", headOnTop(spooky.robot, { scale: 0.9 })],
  ["alien martian invader", headOnTop(spooky.alien, { scale: 0.9 })],

  ["king monarch royal queen emperor prince", hatOnTop(crowns.crown, { scale: 0.92 })],
  ["knight paladin crusader", hatOnTop(crowns.knightHelmet, { scale: 0.92, shiftX: -2 })],
  ["titan spartan trojan gladiator warrior giant", hatOnTop(crowns.spartanHelmet)],
  ["viking norseman", hatOnTop(crowns.vikingHelmet, { scale: 0.98, turn: 0 })],
  ["angel saint", hatOnTop(crowns.halo, { scale: 1.05 })],
  ["ranger warden scout sentinel sheriff", hatOnTop(hats.rangerHat, { scale: 0.95 })],
  ["admiral captain commodore", hatOnTop(hats.admiralHat, { scale: 0.95 })],
  ["pilot aviator flyer", hatOnTop(hats.pilotCap, { scale: 0.98, turn: 0 })],
  ["astronaut cosmonaut spaceman", hatOnTop(hats.spaceHelmet, { scale: 0.95, turn: 0 })],
  ["miner digger prospector", hatOnTop(hats.minerHelmet, { scale: 0.98 })],
  ["pioneer cowboy wrangler rancher outlaw settler", hatOnTop(hats.cowboyHat, { scale: 0.92 })],
  ["wizard magician sorcerer witch", hatOnTop(hats.wizardHat, { scale: 0.88 })],
  ["legend player slugger batter", hatOnTop(hats.ballCap, { scale: 0.95 })],
  ["chef cook baker", hatOnTop(hats.chefHat)],
  ["juggler", hatOnTop(juggledBalls, { scale: 1.05, turn: 0 })],
  ["blaze fury fire flame inferno heat ember torch", hatOnTop(flame, { scale: 0.98, turn: 0 })],
  ["storm thunder thunderstorm rain cloud", hatOnTop(stormCloud, { turn: 0 })],
  ["cedar maple oak pine leaf tree", hatOnTop(leaf)],

  ["rocket launcher spaceship", asLeftStem(long.rocket, { fontX: 20, turn: 30 })],
  ["pencil teacher writer", asLeftStem(long.pencil)],
  ["carrot", asLeftStem(carrot)],
  ["bat basher", throughLetter(long.bat)],
  ["lancer spear cavalier", throughLetter(long.lance, { turn: 30 })],
  ["swordfish sword duelist samurai ninja fencer", throughLetter(long.sword, { pointsDown: true })],
  ["devil trident demon", throughLetter(long.trident, { turn: 26 })],
  ["hammer smith crusher builder carpenter", throughLetter(long.hammer, { turn: 30, scale: 1.05 })],
  ["steelhead pickaxe breaker", throughLetter(long.pickaxe, { turn: 30 })],
  ["paddler rower canoe", throughLetter(long.paddle)],
  ["archer arrow", throughLetter(long.arrow)],
  ["bolt lightning volt charger flash electric", throughLetter(long.lightning, { turn: 22 })],

  ["voyager explorer planet saturn galaxy", space.saturnRing],
  ["orbiter satellite moon", space.orbit],
  ["ionic ion atom isotope proton", space.atom],
  ["comet meteor asteroid", space.comet],
  ["star allstar", space.star],
  ["sun sunshine", space.sun],
  ["nova supernova spark sparkler", space.nova],
  ["laser", space.laser],
  ["jet plane airplane bomber", space.jet],

  ["cyclone tornado twister hurricane typhoon whirlwind", loops.twister],
  ["twirller twirler spinner dancer ribbon", loops.ribbon],
  ["wiggler worm caterpillar", loops.worm],

  ["stomper walker boot kicker hiker runner", moving.boots],
  ["scooter skater roller racer biker driver", moving.scooter],
  ["bouncer jumper springer leaper", moving.spring],
  ["zoomer speedster dasher", moving.speedLines],
  ["nibbler biter muncher chomper", moving.bites],

  ["wave surfer splash tide swimmer river ocean", sea.wave],
  ["anchor sailor mariner skipper", sea.anchor],
  ["navigator helmsman", sea.shipsWheel],
  ["whale orca dolphin", sea.whaleTail],
  ["marlin trout salmon bass tuna fish", sea.leapingFish],

  ["ace", ballpark.spade],
  ["whistler referee ump umpire", ballpark.whistle],
  ["dynamo engine gear engineer mechanic", machines.gear],
  ["scorpion", scorpionTail],
];

const DARK_OBJECT_ROWS: readonly (readonly [words: string, object: LetterObject])[] = [
  ["panther", headOnTop(cats.cat, { tail: "thin" })],
  ["raven crow blackbird vulture", wingedHeadOnTop(birds.bird)],
  ["raider pirate buccaneer corsair", hatOnTop(hats.pirateHat, { scale: 0.95 })],
  ["cannon cannoneer gunner", machines.cannon],
];

const MATERIAL_ROWS: readonly (readonly [words: string, material: Material])[] = [
  ["donut doughnut bagel", materials.donut],
  ["waffle pancake", materials.waffle],
  ["cookie", materials.cookie],
  ["cheese nacho cheddar", materials.cheese],
  ["cupcake cake", materials.cupcake],
  ["cocoa chocolate brownie coffee", materials.cocoa],
  ["tomato apple strawberry cherry berry pepper peach lemon orange lime", materials.fruit],
  ["pumpkin", materials.pumpkin],
  ["pizza", materials.pizza],
  ["gumbo soup stew chili", materials.gumbo],
  ["noodle ramen spaghetti pasta", materials.noodle],
  ["banana", materials.banana],
  ["taco burrito", materials.taco],
  ["pretzel", materials.pretzel],
  ["burger hamburger cheeseburger slider", materials.burger],
  ["biscuit bread toast", materials.biscuit],
  ["muffin blueberry", materials.muffin],
  ["pickle cucumber", materials.pickleSkin],
  ["iron steel metal steeler", { color: (colors) => colors.letter }],
];

const entriesFor = (words: string, entry: WordEntry): [string, WordEntry][] =>
  words.split(" ").map((word) => [word, entry]);

/** Lower-case singular words and what they put on a letter. */
export const WORD_ENTRIES: ReadonlyMap<string, WordEntry> = new Map([
  ...OBJECT_ROWS.flatMap(([words, object]) => entriesFor(words, { object })),
  ...DARK_OBJECT_ROWS.flatMap(([words, object]) => entriesFor(words, { object, dark: true })),
  ...MATERIAL_ROWS.flatMap(([words, material]) => entriesFor(words, { material })),
]);
