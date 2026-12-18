declare module "misaki-js" {
  export function createEnglishG2P(files: {
    json: (name: string) => Promise<unknown>;
    binary: (name: string) => Promise<ArrayBuffer>;
  }): (accent: "us") => Promise<(text: string) => string>;
}
