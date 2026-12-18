import type { FanStyle } from "./fan";
import { body } from "./personBody";
import { portrait } from "./personHead";
import { personMesh } from "./personMesh";
import { accessory } from "./personProps";

/** Build an original seated fan once. Instance attributes supply wardrobe
 * and complexion, while the shared joint layout supports both LODs. */
export function buildSpectator(style: FanStyle, detailed: boolean) {
  const mesh = personMesh(style, detailed);
  body(mesh);
  portrait(mesh);
  accessory(mesh);
  return mesh.finish();
}
