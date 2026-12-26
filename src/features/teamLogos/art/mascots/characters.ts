import { bear, cub, grizzly } from "./animals/bears";
import { jaguar, lion, panther, tiger } from "./animals/bigCats";
import { duck, heron, lark, penguin, raven, seagull } from "./animals/birds";
import { condor, eagle, falcon, hawk, owl } from "./animals/birdsOfPrey";
import { buck, moose, stag } from "./animals/deer";
import { fox, hound, husky, wolf } from "./animals/dogs";
import { bison, bull, mustang, sheep, stallion } from "./animals/farmAndPrairie";
import { bee, butterfly, scorpion } from "./animals/insects";
import { alligator, cobra, dragon, viper } from "./animals/reptiles";
import { marlin, shark, whale } from "./animals/seaAnimals";
import { frog, otter, rabbit } from "./animals/smallAnimals";
import { lynx, wildcat } from "./animals/wildcats";
import { miner, pioneer, ranger } from "./people/outdoors";
import { drone, robot, robotGuard } from "./people/robots";
import { admiral, king, queen } from "./people/royals";
import { alien, ghost } from "./people/spooky";
import { giant, hothead, oldTimer, wizard } from "./people/storybook";
import { astronaut, pilot, pirate } from "./people/travelers";
import { knight, lancer, titan, viking } from "./people/warriors";
import { ace, atom, fist, shield } from "./things/emblems";
import { jet, rayGun } from "./things/machines";
import { comet, nova, planet, rocket, star, sun } from "./things/space";
import { anvil, cannon, compass, gear, hammer } from "./things/tools";
import { cyclone, flame, lightning, stormCloud, tornado } from "./things/weather";
import type { Drawing } from "./types";

export interface Character {
  label: string;
  /** Name words that call for this character, singular and in lower case. */
  words: readonly string[];
  draw: Drawing;
  /** A front view with room behind it for crossed bats or a ball. */
  symmetric?: boolean;
}

/** Animals, people and things. The keys are saved with teams, so never rename one. */
export const CHARACTERS: Readonly<Record<string, Character>> = {
  ace: { label: "Ace of Spades", words: ["ace", "spade", "card"], draw: ace },
  admiral: {
    label: "Admiral",
    words: ["admiral", "captain", "commodore", "sailor", "mariner", "skipper"],
    draw: admiral,
  },
  alien: { label: "Alien", words: ["alien", "martian", "invader"], draw: alien },
  alligator: {
    label: "Alligator",
    words: ["gator", "alligator", "croc", "crocodile"],
    draw: alligator,
  },
  anvil: {
    label: "Anvil",
    words: ["iron", "anvil", "steel", "steeler", "blacksmith", "smith"],
    draw: anvil,
  },
  astronaut: {
    label: "Astronaut",
    words: ["voyager", "astronaut", "cosmonaut", "explorer", "spaceman", "moonwalker"],
    draw: astronaut,
  },
  atom: {
    label: "Atom",
    words: ["ionic", "ion", "atom", "electron", "neutron", "proton", "quark"],
    draw: atom,
  },
  bear: { label: "Bear", words: ["bear", "panda", "kodiak"], symmetric: true, draw: bear },
  bee: { label: "Bee", words: ["bee", "hornet", "wasp", "yellowjacket"], draw: bee },
  bison: { label: "Bison", words: ["bison", "buffalo"], symmetric: true, draw: bison },
  buck: { label: "Buck", words: ["buck"], draw: buck },
  bull: {
    label: "Bull",
    words: ["bull", "ox", "longhorn", "toro", "ram", "goat"],
    symmetric: true,
    draw: bull,
  },
  butterfly: { label: "Butterfly", words: ["monarch", "butterfly"], draw: butterfly },
  cannon: { label: "Cannon", words: ["cannon", "bomber", "gunner"], draw: cannon },
  cobra: { label: "Cobra", words: ["cobra"], draw: cobra },
  comet: { label: "Comet", words: ["comet", "meteor", "asteroid"], draw: comet },
  compass: { label: "Compass", words: ["navigator", "compass"], draw: compass },
  condor: { label: "Condor", words: ["condor", "vulture", "buzzard"], draw: condor },
  cub: { label: "Bear Cub", words: ["cub"], draw: cub },
  cyclone: {
    label: "Cyclone",
    words: ["cyclone", "hurricane", "typhoon", "whirlpool"],
    draw: cyclone,
  },
  dragon: { label: "Dragon", words: ["dragon", "dinosaur", "dino", "rex"], draw: dragon },
  drone: { label: "Drone", words: ["drone", "copter"], draw: drone },
  duck: { label: "Duck", words: ["duck", "goose", "mallard", "geese"], draw: duck },
  eagle: { label: "Eagle", words: ["eagle"], draw: eagle },
  falcon: { label: "Falcon", words: ["falcon", "raptor"], draw: falcon },
  fist: { label: "Fist", words: ["crusher", "fist", "boxer", "puncher"], draw: fist },
  flame: {
    label: "Flame",
    words: ["blaze", "fire", "flame", "inferno", "ember", "heat", "phoenix"],
    draw: flame,
  },
  fox: { label: "Fox", words: ["fox", "vixen"], symmetric: true, draw: fox },
  frog: { label: "Frog", words: ["frog", "toad"], draw: frog },
  gear: { label: "Gear", words: ["dynamo", "gear", "engine", "mechanic"], draw: gear },
  ghost: {
    label: "Ghost",
    words: ["phantom", "ghost", "spirit", "specter", "haunt", "spook"],
    draw: ghost,
  },
  giant: {
    label: "Giant",
    words: ["giant", "ogre", "troll", "colossus", "goliath", "behemoth"],
    draw: giant,
  },
  grizzly: { label: "Grizzly Bear", words: ["grizzly"], symmetric: true, draw: grizzly },
  hammer: { label: "Hammer", words: ["hammer", "mallet", "builder", "carpenter"], draw: hammer },
  hawk: { label: "Hawk", words: ["hawk", "osprey", "kestrel"], draw: hawk },
  heron: { label: "Heron", words: ["heron", "crane", "egret", "stork", "flamingo"], draw: heron },
  hothead: { label: "Hothead", words: ["fury", "rage", "madman"], draw: hothead },
  hound: {
    label: "Hound Dog",
    words: ["hound", "bulldog", "beagle", "terrier", "pup", "puppy", "dog", "doggy"],
    draw: hound,
  },
  husky: { label: "Husky", words: ["husky", "malamute"], symmetric: true, draw: husky },
  jaguar: {
    label: "Jaguar",
    words: ["jaguar", "leopard", "cheetah", "ocelot"],
    symmetric: true,
    draw: jaguar,
  },
  jet: { label: "Jet Plane", words: ["jet", "plane"], draw: jet },
  king: { label: "King", words: ["king", "royal", "emperor", "prince", "duke"], draw: king },
  knight: { label: "Knight", words: ["knight", "paladin", "crusader", "cavalier"], draw: knight },
  lancer: { label: "Lancer", words: ["lancer", "jouster"], draw: lancer },
  lark: {
    label: "Lark",
    words: ["lark", "robin", "wren", "finch", "sparrow", "bird", "songbird", "canary"],
    draw: lark,
  },
  lightning: {
    label: "Lightning",
    words: ["thunder", "lightning", "thunderbolt", "bolt", "volt", "charger"],
    draw: lightning,
  },
  lion: { label: "Lion", words: ["lion"], symmetric: true, draw: lion },
  lynx: { label: "Lynx", words: ["lynx"], symmetric: true, draw: lynx },
  marlin: {
    label: "Marlin",
    words: ["marlin", "fish", "trout", "salmon", "swordfish", "tarpon"],
    draw: marlin,
  },
  miner: { label: "Miner", words: ["miner", "digger", "prospector"], draw: miner },
  moose: { label: "Moose", words: ["moose", "caribou"], draw: moose },
  mustang: { label: "Mustang", words: ["mustang", "bronco", "colt", "pony"], draw: mustang },
  nova: { label: "Nova", words: ["nova", "supernova", "burst"], draw: nova },
  oldTimer: {
    label: "Old-Timer",
    words: ["legend", "oldtimer", "veteran", "classic"],
    draw: oldTimer,
  },
  otter: { label: "Otter", words: ["otter", "beaver", "badger", "muskrat", "weasel"], draw: otter },
  owl: { label: "Owl", words: ["owl", "hooter"], draw: owl },
  panther: { label: "Panther", words: ["panther"], draw: panther },
  penguin: { label: "Penguin", words: ["penguin", "puffin"], draw: penguin },
  pilot: { label: "Pilot", words: ["pilot", "aviator"], draw: pilot },
  pioneer: {
    label: "Pioneer",
    words: [
      "pioneer",
      "trapper",
      "frontiersman",
      "settler",
      "trailblazer",
      "mountaineer",
      "lumberjack",
    ],
    draw: pioneer,
  },
  pirate: { label: "Pirate", words: ["pirate", "buccaneer", "corsair"], draw: pirate },
  planet: { label: "Planet", words: ["orbiter", "planet", "saturn", "satellite"], draw: planet },
  queen: { label: "Queen", words: ["queen", "princess"], draw: queen },
  rabbit: { label: "Rabbit", words: ["rabbit", "bunny", "hare", "jackrabbit"], draw: rabbit },
  ranger: { label: "Ranger", words: ["ranger", "scout", "camper"], draw: ranger },
  raven: { label: "Raven", words: ["raven", "crow", "blackbird"], draw: raven },
  rayGun: { label: "Ray Gun", words: ["laser", "blaster", "phaser"], draw: rayGun },
  robot: { label: "Robot", words: ["robot", "bot", "machine"], draw: robot },
  robotGuard: { label: "Robot Guard", words: ["sentinel", "android", "cyborg"], draw: robotGuard },
  rocket: { label: "Rocket", words: ["rocket", "missile"], draw: rocket },
  scorpion: { label: "Scorpion", words: ["scorpion", "crab", "lobster"], draw: scorpion },
  seagull: { label: "Seagull", words: ["gull", "seagull", "pelican"], draw: seagull },
  shark: { label: "Shark", words: ["shark"], draw: shark },
  sheep: { label: "Sheep", words: ["sheep", "lamb"], draw: sheep },
  shield: {
    label: "Shield",
    words: ["warden", "guard", "guardian", "defender", "sheriff"],
    draw: shield,
  },
  stag: { label: "Stag", words: ["stag", "elk", "deer"], draw: stag },
  stallion: { label: "Stallion", words: ["stallion", "horse", "maverick"], draw: stallion },
  star: { label: "Star", words: ["star", "allstar"], draw: star },
  stormCloud: {
    label: "Storm Cloud",
    words: ["storm", "cloud", "rain", "tempest"],
    draw: stormCloud,
  },
  sun: { label: "Sun", words: ["sun", "sunshine", "solar"], draw: sun },
  tiger: { label: "Tiger", words: ["tiger", "bengal"], symmetric: true, draw: tiger },
  titan: {
    label: "Titan",
    words: ["titan", "spartan", "trojan", "gladiator", "warrior"],
    draw: titan,
  },
  tornado: { label: "Tornado", words: ["tornado", "twister"], draw: tornado },
  viking: {
    label: "Viking",
    words: ["raider", "viking", "norseman", "barbarian", "marauder"],
    draw: viking,
  },
  viper: {
    label: "Viper",
    words: ["viper", "rattler", "snake", "python", "serpent", "rattlesnake", "diamondback"],
    symmetric: true,
    draw: viper,
  },
  whale: { label: "Whale", words: ["whale", "orca", "narwhal", "dolphin"], draw: whale },
  wildcat: {
    label: "Wildcat",
    words: ["wildcat", "cat", "cougar", "puma", "bobcat", "catamount", "kitten", "kitty"],
    symmetric: true,
    draw: wildcat,
  },
  wizard: { label: "Wizard", words: ["wizard", "mage", "sorcerer", "warlock"], draw: wizard },
  wolf: {
    label: "Wolf",
    words: ["wolf", "coyote", "wolverine", "werewolf"],
    symmetric: true,
    draw: wolf,
  },
};
