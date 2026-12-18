import type { TimeOfDay } from "@feat/gameplay/broadcast/ui/preferences";
import { Color, DirectionalLight, Fog, HemisphereLight, Vector3 } from "three";

// sRGB art direction converted to linear space by Three. One shadow map is
// shared by the sun and the dominant flood bank. The cross light casts none.
const looks = {
  day: {
    horizon: 0xe2eff8,
    zenith: 0x629eda,
    clouds: 0xf8fcff,
    haze: 0xc5d8e5,
    sky: 0xc9e2ff,
    ground: 0xa79d84,
    ambient: 2.05,
    key: 0xfff0d7,
    strength: 2.6,
    x: -65,
    y: 100,
    z: 65,
    fill: 0.14,
    lamps: 0.1,
    windows: 0,
  },
  sunset: {
    horizon: 0xffad73,
    zenith: 0x605798,
    clouds: 0xff9e6d,
    haze: 0xdd9f88,
    sky: 0xb6b5ec,
    ground: 0xc29683,
    ambient: 1.62,
    key: 0xffbb77,
    strength: 3.1,
    x: -65,
    y: 30,
    z: 118,
    fill: 1.2,
    lamps: 2.5,
    windows: 0.55,
  },
  night: {
    horizon: 0x374670,
    zenith: 0x09112a,
    clouds: 0x364265,
    haze: 0x293858,
    sky: 0x819acf,
    ground: 0x837b74,
    ambient: 1.02,
    key: 0xe1eeff,
    strength: 2.8,
    x: -53,
    y: 88,
    z: -46,
    fill: 2.4,
    lamps: 7,
    windows: 1.6,
  },
};

export function createSkyUniforms() {
  return {
    horizon: { value: new Color() },
    zenith: { value: new Color() },
    cloudTint: { value: new Color() },
    disc: { value: new Vector3() },
    dusk: { value: 0 },
    dark: { value: 0 },
  };
}

export function lightPark(
  time: TimeOfDay,
  sky: ReturnType<typeof createSkyUniforms>,
  lights: { hemi: HemisphereLight; key: DirectionalLight; fill: DirectionalLight; fog: Fog },
) {
  const look = looks[time];
  const { hemi, key, fill, fog } = lights;
  key.position.set(look.x, look.y, look.z);
  key.color.setHex(look.key);
  key.intensity = look.strength;
  key.shadow.needsUpdate = true;
  fill.intensity = look.fill;
  hemi.color.setHex(look.sky);
  hemi.groundColor.setHex(look.ground);
  hemi.intensity = look.ambient;
  fog.color.setHex(look.haze);
  fog.near = time === "day" ? 120 : 100;
  fog.far = time === "night" ? 260 : 350;
  sky.horizon.value.setHex(look.horizon);
  sky.zenith.value.setHex(look.zenith);
  sky.cloudTint.value.setHex(look.clouds);
  sky.disc.value.copy(key.position).sub(key.target.position).normalize();
  if (time === "night") sky.disc.value.set(0.45, 0.48, 0.8).normalize();
  sky.dusk.value = Number(time === "sunset");
  sky.dark.value = Number(time === "night");
  return { lamps: look.lamps, windows: look.windows };
}
