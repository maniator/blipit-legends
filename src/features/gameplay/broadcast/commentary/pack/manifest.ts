import bartUsBin from "misaki-js/data/bart-us.bin?url";
import bartUsJson from "misaki-js/data/bart-us.json?url";
import spacyTokenizerJson from "misaki-js/data/spacy-tokenizer.json?url";
import taggerJson from "misaki-js/data/tagger.json?url";
import usGoldJson from "misaki-js/data/us_gold.json?url";
import usSilverJson from "misaki-js/data/us_silver.json?url";
import wasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";

import type { Resource } from "./assets";

// The two KittenML artifacts are fetched directly from the publisher only
// on request. The matching WASM binary and US lexicon ship from this origin.
const repository =
  "https://huggingface.co/KittenML/kitten-tts-nano-0.8-int8/resolve/84781d74e29ee25217551556398b42f80593a813/";
export const packFiles = {
  model: {
    url: repository + "kitten_tts_nano_v0_8.onnx",
    bytes: 24369971,
    sha256: "f7b0afcbee92870b32b8e0276d855b954dc25470c9f051b376ac7eee537c76fc",
  },
  voices: {
    url: repository + "voices.npz",
    bytes: 3278902,
    sha256: "8aa7cee235abb0739cb51e6559685f65a4dacd95568833d05699b1633f519b3f",
  },
  wasm: {
    url: wasm,
    bytes: 14848852,
    sha256: "4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d",
  },
  "bart-us.bin": {
    url: bartUsBin,
    bytes: 3006204,
    sha256: "72114ec5a38b196b488b452ab2bb5d184ccf45b12b5582b996c723ce2e599e6c",
  },
  "bart-us.json": {
    url: bartUsJson,
    bytes: 4710,
    sha256: "4c5800b0ca77cf9d876b1b6a79a88c17a91217cafc9375cebb97d1f8ff6630ee",
  },
  "spacy-tokenizer.json": {
    url: spacyTokenizerJson,
    bytes: 79986,
    sha256: "2ed8a35dddb44f4916b3c53aea3410f993de2514a8948036914bb0c4dcbc0c9f",
  },
  "tagger.json": {
    url: taggerJson,
    bytes: 9585015,
    sha256: "5b5731f10f02da860d4d61e2d965450d6c6f619ce1d56190af85c2e301ecd310",
  },
  "us_gold.json": {
    url: usGoldJson,
    bytes: 3000469,
    sha256: "dc414872a49a28ae6c141463d502fd945f3b2fde040484fdc47d00cc4612686f",
  },
  "us_silver.json": {
    url: usSilverJson,
    bytes: 3099517,
    sha256: "de8f67be911bb6c659187b4a65fd966b6a30e56350e0f790d763210b053ac475",
  },
} satisfies Record<string, Resource>;

export type SpeechFiles = Record<keyof typeof packFiles, ArrayBuffer>;
