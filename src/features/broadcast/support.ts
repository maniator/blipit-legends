/** Null when 3D Broadcast can run here, otherwise why not, in words for the viewer. */
export const broadcastSupport = (): string | null => {
  if (typeof WebGL2RenderingContext === "undefined")
    return "3D Broadcast needs WebGL 2, which this browser does not offer.";
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2");
  if (!context)
    return "3D Broadcast needs WebGL 2, which is turned off or unavailable here. Turning on hardware acceleration in the browser's settings may help.";
  // Browsers allow only a few contexts at once, so give this one back.
  context.getExtension("WEBGL_lose_context")?.loseContext();
  return null;
};
