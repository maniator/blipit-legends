import { cupcake, donut, muffin, waffle } from "./bakery";
import { ball, bat, glove, plate } from "./baseball";
import { cocoa, gumbo, noodle, popcorn } from "./bowls";
import { bagel, biscuit, cookie, pretzel } from "./bread";
import { apple, banana, lemon, tomato } from "./fruit";
import { burger, hotdog, pizza, taco } from "./meals";
import type { Food } from "./types";
import { corn, peanut, pickle, potato, pumpkin } from "./vegetables";

interface FoodEntry {
  label: string;
  /** Name words that call for this food, singular and in lower case. */
  words: readonly string[];
  food: Food;
}

/** The keys are saved with teams, so never rename one. */
export const FOODS: Readonly<Record<string, FoodEntry>> = {
  apple: { label: "Apple", words: ["apple", "peach", "cherry", "plum", "berry"], food: apple },
  bagel: { label: "Bagel", words: ["bagel"], food: bagel },
  banana: { label: "Banana", words: ["banana", "plantain"], food: banana },
  biscuit: { label: "Biscuit", words: ["biscuit", "cracker", "dumpling"], food: biscuit },
  burger: { label: "Burger", words: ["burger", "hamburger", "slider", "sandwich"], food: burger },
  cocoa: {
    label: "Hot Cocoa",
    words: ["cocoa", "coffee", "latte", "mocha", "espresso", "tea", "java", "mug"],
    food: cocoa,
  },
  cookie: { label: "Cookie", words: ["cookie", "chip"], food: cookie },
  corn: { label: "Corn", words: ["corn", "maize", "husker"], food: corn },
  cupcake: { label: "Cupcake", words: ["cupcake", "cake", "sundae"], food: cupcake },
  donut: { label: "Donut", words: ["donut", "doughnut"], food: donut },
  glove: { label: "Baseball Glove", words: ["glove", "mitt"], food: glove },
  gumbo: {
    label: "Gumbo",
    words: ["gumbo", "soup", "stew", "chowder", "chili", "curry"],
    food: gumbo,
  },
  hotdog: {
    label: "Hot Dog",
    words: ["hotdog", "sausage", "wiener", "frank", "bratwurst", "brat", "dog"],
    food: hotdog,
  },
  lemon: { label: "Lemon", words: ["lemon", "lime", "mango"], food: lemon },
  muffin: { label: "Muffin", words: ["muffin", "blueberry", "scone"], food: muffin },
  noodle: {
    label: "Noodles",
    words: ["noodle", "ramen", "pasta", "spaghetti", "pho", "udon", "macaroni"],
    food: noodle,
  },
  peanut: { label: "Peanut", words: ["peanut", "nut", "goober", "almond"], food: peanut },
  pickle: { label: "Pickle", words: ["pickle", "cucumber", "gherkin", "zucchini"], food: pickle },
  pizza: { label: "Pizza", words: ["pizza", "slice", "pie"], food: pizza },
  popcorn: { label: "Popcorn", words: ["popcorn", "kernel"], food: popcorn },
  potato: { label: "Potato", words: ["potato", "spud", "tater", "yam"], food: potato },
  pretzel: { label: "Pretzel", words: ["pretzel"], food: pretzel },
  pumpkin: { label: "Pumpkin", words: ["pumpkin", "squash"], food: pumpkin },
  taco: { label: "Taco", words: ["taco", "burrito", "nacho", "quesadilla"], food: taco },
  tomato: { label: "Tomato", words: ["tomato", "ketchup", "salsa"], food: tomato },
  waffle: { label: "Waffle", words: ["waffle", "pancake", "toast"], food: waffle },
};

/** The plain baseball characters. A name that says nothing else gets one of these. */
export const BASEBALL_ITEMS: Readonly<Record<string, FoodEntry>> = {
  ball: { label: "Baseball", words: ["baseball", "ball"], food: ball },
  bat: { label: "Baseball Bat", words: [], food: bat },
  plate: { label: "Home Plate", words: [], food: plate },
};
