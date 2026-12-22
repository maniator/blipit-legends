import {
  MeshStandardMaterial,
  ShaderLib,
  Texture,
  Vector3,
  type WebGLProgramParametersWithUniforms,
} from "three";
import { expect, it } from "vitest";

import type { CharacterTextures } from "./assets";
import { createKitMaterial } from "./kitMaterial";

const compile = (material: MeshStandardMaterial): string => {
  const { vertexShader, fragmentShader } = ShaderLib.physical;
  const shader = { uniforms: {}, vertexShader, fragmentShader };
  material.onBeforeCompile(shader as unknown as WebGLProgramParametersWithUniforms, null as never);
  return shader.fragmentShader;
};

it("finds every line of three's shader that the uniform replaces", () => {
  const textures = new Proxy({}, { get: () => new Texture() }) as CharacterTextures;
  const written = compile(
    createKitMaterial(textures, null, [0, 0, 0], { amount: { value: new Vector3() }, seed: 0 }),
  );
  // Folded cloth is turned towards the eye before it is lit.
  expect(written).toContain("vec3 toEye = normalize( vViewPosition );");
  expect(written.indexOf("vec3 toEye")).toBeLessThan(
    written.indexOf("#include <lights_physical_fragment>"),
  );
  expect(written).toContain("gl_FrontFacing || (");
  expect(written).toContain("RE_Direct_Cloth( const in");
  expect(written).toContain("vec3 neutral = diffuseColor.rgb");
  expect(written).toContain("texture2D( clothNormal, vNormalMapUv )");
  expect(written).toContain("float roughnessFactor = detail.b;");
  expect(written).toContain("float metalnessFactor = metal;");
});
