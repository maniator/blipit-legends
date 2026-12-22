import { DoubleSide, FrontSide, MeshStandardMaterial, type Side, type Texture } from "three";

interface SurfaceOptions {
  roughness: number;
  metalness?: number;
  /** How strongly the shared speckle and stains show. */
  wear: number;
  side?: Side;
}

/** Vertex-coloured surface weathered by the shared detail texture, mapped in metres. */
export const createSurface = (
  detail: Texture,
  options: SurfaceOptions,
  concrete: Texture | null = null,
): MeshStandardMaterial => {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: options.roughness,
    metalness: options.metalness ?? 0,
    side: options.side ?? FrontSide,
  });
  material.defines = { ...material.defines, USE_UV: "", ...(concrete && { CONCRETE: "" }) };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.detailMap = { value: detail };
    if (concrete) shader.uniforms.concretePhoto = { value: concrete };
    shader.uniforms.wear = { value: options.wear };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform sampler2D detailMap;\nuniform sampler2D concretePhoto;\nuniform float wear;",
      )
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
        float stain = texture2D(detailMap, vUv * vec2(0.09, 0.03) + 0.2).b;
        #ifdef CONCRETE
          // Photographed pits and trowel marks; the picture is relative to its average.
          vec3 marks = texture2D(concretePhoto, vUv * 0.37).rgb * 4.0;
          diffuseColor.rgb *= mix(vec3(1.0), marks, wear) * (1.0 + wear * (stain - 0.5) * 0.9);
        #else
          float speckle = texture2D(detailMap, vUv * 0.45).a;
          diffuseColor.rgb *= 1.0 + wear * ((speckle - 0.5) * 0.55 + (stain - 0.5) * 0.9);
        #endif`,
      );
  };
  return material;
};

export const createSurfaces = (detail: Texture, concrete: Texture) => ({
  masonry: createSurface(detail, { roughness: 0.92, wear: 0.75 }, concrete),
  painted: createSurface(detail, { roughness: 0.62, wear: 0.22 }),
  metal: createSurface(detail, { roughness: 0.45, metalness: 0.35, wear: 0.2, side: DoubleSide }),
});

export type Surfaces = ReturnType<typeof createSurfaces>;

/** Reflective glazing with lit rooms behind it, in the colour of each vertex. */
export const createGlass = (lit: number): MeshStandardMaterial => {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.14,
    metalness: 0.1,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lit = { value: lit };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float lit;")
      .replace(
        "#include <color_fragment>",
        "vec3 room = vColor.rgb;\ndiffuseColor.rgb = vec3(0.03);",
      )
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += room * lit;");
  };
  return material;
};
