import { CanvasTexture, SRGBColorSpace, Texture } from "three";

/** The v1 skin atlas has separate, mirrored hand islands below y=818.
 * Paint the leather on the original skinned hands so every phalanx deforms
 * the glove, including the top hand sliding up the handle during a bunt. */
export function battingGloves(source: Texture) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas texture rendering is unavailable");
  context.drawImage(source.image as CanvasImageSource, 0, 0, 1024, 1024);
  for (const left of [true, false]) {
    const start = left ? 584 : 366;
    context.fillStyle = "#e9e8e2";
    context.fillRect(start, 818, 202, 205);
    // Dark stretch panel under the knuckles, perforations and cuff binding.
    context.fillStyle = "#3d4555";
    context.fillRect(left ? 642 : 453, 928, 55, 8);
    for (let y = 941; y < 975; y += 6) {
      for (let x = 0; x < 5; x++) context.fillRect((left ? 647 : 462) + x * 8, y, 2, 2);
    }
    const wrist = left ? 744 : 0;
    context.fillRect(wrist, 102, 36, 146);
    context.fillStyle = "#d6d4cd";
    context.fillRect(left ? 748 : 30, 102, 4, 146);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 4;
  return texture;
}
