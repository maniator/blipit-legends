export interface Credit {
  what: string;
  /** Who made it and what we did with it, in plain words. */
  by: string;
  license: string;
  source: string;
  licenseUrl: string;
}

/** Full license texts of the software 3D Broadcast is built with, eSpeak NG's source included. */
const THIRD_PARTY = "/broadcast/third-party-licenses.txt";
const CC0 = {
  license: "CC0 1.0 (public domain)",
  licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
};
const CC_BY = {
  license: "CC BY 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
};
const APACHE = {
  license: "Apache License 2.0",
  licenseUrl: "https://www.apache.org/licenses/LICENSE-2.0",
};
const mit = (source: string, file = "blob/main/LICENSE") => ({
  license: "MIT License",
  source,
  licenseUrl: `${source}/${file}`,
});

/**
 * Work by other people that ships in the game. `docs/broadcast/assets.md` has the full record of
 * where each file came from; keep the two in step.
 */
export const CREDITS: readonly { title: string; items: readonly Credit[] }[] = [
  {
    title: "People",
    items: [
      {
        what: "Players, coaches, umpires and fans",
        by: "Microsoft Rocketbox avatars. Copyright © 2020 Microsoft. Refitted, simplified and dressed for the ballpark.",
        license: "MIT License",
        source: "https://github.com/microsoft/Microsoft-Rocketbox",
        licenseUrl: "/broadcast/characters/LICENSE-rocketbox.txt",
      },
      {
        what: "Skeleton the players move with",
        by: "MakeHuman community. Reshaped and simplified.",
        source: "http://www.makehumancommunity.org",
        ...CC0,
      },
      {
        what: "Fielders’ gloves",
        by: "“glove_6-6-20_deci600k”, a 3D scan by lamont-media. Simplified, recolored and fitted to our players.",
        source: "https://sketchfab.com/3d-models/521804314ee74a3e976c84e235757ea0",
        ...CC_BY,
      },
      {
        what: "Baseball shoes",
        by: "“Used Cleat 3D Scan - UltraHD Sample”, a 3D scan by 3dscanx. Simplified, recolored and fitted to our players.",
        source: "https://sketchfab.com/3d-models/bea4014ee75241d98b0053641d15f91e",
        ...CC_BY,
      },
    ],
  },
  {
    title: "Movement",
    items: [
      {
        what: "Walking",
        by: "“100STYLE” by Ian Mason, Sebastian Starke and Taku Komura, converted by seu-zuxing. Shortened and fitted to our players.",
        license: "CC BY 4.0",
        source: "https://www.ianxmason.com/100style/",
        licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      },
      {
        what: "Running, swinging, jumping for joy, high fives and handshakes",
        by: "Carnegie Mellon University motion capture database, mocap.cs.cmu.edu, created with funding from NSF EIA-0196217. Shortened and fitted to our players.",
        license: "Free to use, not to be resold as recordings",
        source: "http://mocap.cs.cmu.edu",
        licenseUrl: "http://mocap.cs.cmu.edu/faqs.php",
      },
      {
        what: "Standing, stretching, looking around, cheering, clapping and sulking",
        by: "Microsoft Rocketbox motion recordings. Copyright © 2020 Microsoft. Shortened and fitted to our players.",
        license: "MIT License",
        source: "https://github.com/microsoft/Microsoft-Rocketbox",
        licenseUrl: "/broadcast/characters/LICENSE-rocketbox.txt",
      },
    ],
  },
  {
    title: "Ballpark",
    items: [
      {
        what: "Photos of grass, dirt, concrete and buildings",
        by: "ambientCG. Resized and made to repeat.",
        source: "https://ambientcg.com",
        ...CC0,
      },
      {
        what: "Photos of the sky",
        by: "“Kloofendal 48d Partly Cloudy” and “Belfast Sunset” by Poly Haven. Cropped, resized and turned.",
        source: "https://polyhaven.com",
        ...CC0,
      },
    ],
  },
  {
    title: "Sound",
    items: [
      {
        what: "Orchestra in the main theme, TV break music and walk-up songs",
        by: "Versilian Studios Chamber Orchestra 2, Community Edition, by Versilian Studios. Our own music, played with its recorded instruments.",
        source: "https://github.com/sgossner/VSCO-2-CE",
        ...CC0,
      },
      {
        what: "Guitars in the walk-up songs and TV break music",
        by: "Black And Green Guitars, by Karoryfer Samples. Our own songs, played with its recorded instruments.",
        source: "https://github.com/sfzinstruments/karoryfer.black-and-green-guitars",
        ...CC0,
      },
      {
        what: "Drums in the walk-up songs and TV break music",
        by: "Virtuosity Drums, by Versilian Studios and Karoryfer Samples. Our own songs, played with its recorded instruments.",
        source: "https://github.com/sfzinstruments/virtuosity_drums",
        ...CC0,
      },
      {
        what: "Bass, piano, organ and a trombone in the walk-up songs and TV break music",
        by: "MuseScore General. Copyright © 2018-2021 S. Christian Collins, © 2014-2017 Michael Cowgill, © 2000-2002, 2008 Frank Wen and others.",
        license: "MIT License",
        source: "https://packages.ubuntu.com/noble/musescore-general-soundfont",
        licenseUrl: "https://opensource.org/license/mit",
      },
      {
        what: "“Take Me Out to the Ball Game”",
        by: "Words by Jack Norworth, music by Albert Von Tilzer, 1908. New arrangement.",
        license: "Public domain in the United States",
        source: "https://en.wikipedia.org/wiki/Take_Me_Out_to_the_Ball_Game",
        licenseUrl: "https://en.wikipedia.org/wiki/Take_Me_Out_to_the_Ball_Game",
      },
      {
        what: "Umpire, player, stadium announcer and crowd voices",
        by: "Invented with the Qwen3-TTS voice model by the Qwen team. No real person's voice is copied.",
        source: "https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign",
        ...APACHE,
      },
      {
        what: "Announcers Walt Brannigan and Jim Calder",
        by: "The announcers' voices are made by AI. Performed with the VibeVoice model, copyright © Microsoft Corporation, in voices invented with Qwen3-TTS by the Qwen team (Walt) and Maya1 by Maya Research, with the SNAC decoder by Hubert Siuzdak (Jim). No real person's voice is copied.",
        source: "https://huggingface.co/microsoft/VibeVoice-1.5B",
        license: "MIT License",
        licenseUrl: "https://huggingface.co/microsoft/VibeVoice-1.5B",
      },
      {
        what: "Real applause, cheers, crowds and clapping hands",
        by: "Freesound recordings by eeease, FoolBoyMedia, cognito perceptu, phillyfan972, AlaskaRobotics, jayfrosting, jentlemen, HowardV, phmiller42, meisterleise and lafashion, from the FSD50K collection. Cut and mixed.",
        source: "https://freesound.org",
        ...CC0,
      },
      {
        what: "Studio announcer voices and the crowd singing",
        by: "Kokoro-82M voice model by hexgrad, with kokoro-js.",
        source: "https://huggingface.co/hexgrad/Kokoro-82M",
        ...APACHE,
      },
      {
        what: "Pronunciation for the studio voices",
        by: "eSpeak NG and its contributors, through phonemizer.js.",
        license: "GPL 3.0 or later",
        source: "https://github.com/espeak-ng/espeak-ng",
        licenseUrl: THIRD_PARTY,
      },
      {
        what: "Running the studio voices in your browser",
        by: "ONNX Runtime. Copyright © Microsoft Corporation.",
        license: "MIT License",
        source: "https://github.com/microsoft/onnxruntime",
        licenseUrl: THIRD_PARTY,
      },
    ],
  },
  {
    title: "Software",
    items: [
      {
        what: "3D graphics",
        by: "three.js authors.",
        license: "MIT License",
        source: "https://github.com/mrdoob/three.js",
        licenseUrl: THIRD_PARTY,
      },
      {
        what: "App framework",
        by: "React. Copyright © Meta Platforms, Inc. and affiliates.",
        ...mit("https://github.com/facebook/react"),
      },
      {
        what: "Saved games and teams",
        by: "RxDB by Daniel Meyer and contributors.",
        license: "Apache License 2.0",
        source: "https://github.com/pubkey/rxdb",
        licenseUrl: "https://www.apache.org/licenses/LICENSE-2.0",
      },
      {
        what: "Inter typeface",
        by: "The Inter Project Authors.",
        license: "SIL Open Font License 1.1",
        source: "https://github.com/rsms/inter",
        licenseUrl: "https://openfontlicense.org",
      },
      {
        what: "Barlow Condensed typeface",
          by: "The Barlow Project Authors.",
          license: "SIL Open Font License 1.1",
          source: "https://github.com/jpt/barlow",
          licenseUrl: "https://openfontlicense.org",
        },
        {
          what: "Lettering in the logo",
        by: "Caprasimo by The Caprasimo Project Authors, redrawn in places.",
        license: "SIL Open Font License 1.1",
        source: "https://github.com/docrepair-fonts/caprasimo-fonts",
        licenseUrl: "https://openfontlicense.org",
      },
      {
        what: "Letters in team logos",
        by: "Titan One by Rodrigo Fuenzalida and Alfa Slab One by JM Solé. Turned into shapes.",
        license: "SIL Open Font License 1.1",
        source: "https://github.com/google/fonts/tree/main/ofl",
        licenseUrl: "https://openfontlicense.org",
      },
    ],
  },
];
