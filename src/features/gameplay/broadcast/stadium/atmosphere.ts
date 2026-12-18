import type { TimeOfDay } from "@feat/gameplay/broadcast/ui/preferences";
import * as THREE from "three";

import { createSkyUniforms, lightPark } from "./lighting";
import type { StadiumQuality } from "./materials";
import { visualNoise } from "./materials";

export function createAtmosphere(group: THREE.Group) {
  const uniforms = createSkyUniforms();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(395, 36, 22),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms,
      vertexShader: `
        varying vec3 direction;
        void main() {
          direction = position - cameraPosition;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 direction;
        uniform vec3 horizon,zenith,cloudTint,disc;
        uniform float dusk,dark;
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i=floor(p), f=fract(p);
          vec2 u=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),
            mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);
        }
        void main() {
          vec3 d=normalize(direction);
          float h=max(d.y,0.);
          vec3 color=mix(horizon,zenith,pow(h,.48));
          float alignment=max(dot(d,disc),0.);
          float glow=pow(alignment,9.);
          color+=dusk*vec3(1.,.32,.06)*glow;
          vec2 p=(d.xz / max(h+.18,.22))*4.0;
          float f=.60*noise(p)+.24*noise(p*2.1)+.11*noise(p*4.3)+.05*noise(p*8.7);
          float clouds=smoothstep(.57,.76,f)*smoothstep(.04,.25,h);
          float stars=step(.998,hash(floor(d.xz*500.)))*smoothstep(.18,.7,h);
          color+=dark*vec3(.42,.47,.53)*stars;
          color=mix(color,cloudTint*(.74+.3*f)+dusk*glow*vec3(.55,.23,.11),clouds*.84);
          float disk=smoothstep(.99979,.99988,alignment);
          vec3 tint=mix(vec3(1.,.82,.53),vec3(.7,.81,1.),dark);
          color+=(1.-.8*clouds)*tint*(disk*4.+pow(alignment,180.)*(.3-.24*dark));
          gl_FragColor=vec4(color,1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  sky.renderOrder = -100;
  group.add(sky);

  const hemi = new THREE.HemisphereLight(0xc9e2ff, 0xa79d84, 2.05);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d7, 2.6);
  sun.position.set(-65, 100, 65);
  sun.target.position.set(0, 0, 20);
  sun.shadow.camera.left = -44;
  sun.shadow.camera.right = 44;
  sun.shadow.camera.top = 44;
  sun.shadow.camera.bottom = -44;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 230;
  sun.shadow.normalBias = 0.03;
  sun.shadow.bias = -0.00008;
  sun.shadow.radius = 3;
  const fill = new THREE.DirectionalLight(0xc7deff, 0);
  fill.position.set(63, 68, 91);
  fill.target = sun.target;
  group.add(sun, sun.target, fill);
  const fog = new THREE.Fog(0xc5d8e5, 120, 350);
  const setTimeOfDay = (time: TimeOfDay) =>
    lightPark(time, uniforms, { hemi, key: sun, fill, fog });
  setTimeOfDay("day");
  return {
    fog,
    setTimeOfDay,
    setQuality: (quality: StadiumQuality) => {
      sun.castShadow = quality !== "low";
      const resolution = quality === "ultra" ? 4096 : quality === "high" ? 2048 : 1024;
      if (sun.shadow.mapSize.x !== resolution) {
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        sun.shadow.mapSize.set(resolution, resolution);
        sun.shadow.needsUpdate = true;
      }
    },
    dispose: () => sun.shadow.dispose(),
  };
}

function skylineMaterial() {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  const lit = new Uint8Array(pixels.length);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const window = x % 8 > 1 && x % 8 < 7 && y % 8 > 2 && y % 8 < 7;
      const tint = window ? 116 + visualNoise(Math.floor(x / 8), Math.floor(y / 8)) * 44 : 216;
      const i = (y * size + x) * 4;
      pixels[i] = tint;
      pixels[i + 1] = tint + (window ? 12 : 0);
      pixels[i + 2] = tint + (window ? 23 : 0);
      pixels[i + 3] = 255;
      if (window && visualNoise(Math.floor(x / 8), Math.floor(y / 8) + 91) > 0.4) {
        lit.set([255, 177, 93, 255], i);
      }
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 4);
  texture.generateMipmaps = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  const emissiveMap = new THREE.DataTexture(lit, size, size);
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.repeat.copy(texture.repeat);
  emissiveMap.generateMipmaps = true;
  emissiveMap.minFilter = THREE.LinearMipmapLinearFilter;
  emissiveMap.needsUpdate = true;
  return new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.92,
    emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 0,
  });
}

// A tree-lined park and commercial skyline beyond the bleachers; no real team/stadium branding.
export function createScenery(group: THREE.Group) {
  const leaves = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ roughness: 0.99 }),
    650,
  );
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.19, 0.31, 1, 7),
    new THREE.MeshStandardMaterial({ color: 0x6e5944, roughness: 1 }),
    130,
  );
  const buildings = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), skylineMaterial(), 25);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 130; i++) {
    const angle = (i / 130) * Math.PI * 2 + visualNoise(i, 11) * 0.035;
    const r = 145 + 24 * visualNoise(i, 17);
    const height = 6 + 7 * visualNoise(i, 21);
    const x = Math.sin(angle) * r;
    const z = 35 + Math.cos(angle) * r;
    dummy.position.set(x, height * 0.35, z);
    dummy.scale.set(1, height * 0.7, 1);
    dummy.rotation.y = 0;
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    for (let j = 0; j < 5; j++) {
      const size = height * (0.23 + visualNoise(i, j) * 0.12);
      const a = (j / 4) * Math.PI * 2 + i;
      const offset = j === 4 ? 0 : size * 0.65;
      dummy.position.set(
        x + Math.cos(a) * offset,
        height * 0.7 + (j === 4 ? size * 0.55 : 0),
        z + Math.sin(a) * offset,
      );
      dummy.scale.set(size, size * 1.08, size * 0.91);
      dummy.rotation.set(i % 2, j * 1.5, 0.4);
      dummy.updateMatrix();
      const tint = visualNoise(i, j + 31);
      leaves.setMatrixAt(i * 5 + j, dummy.matrix);
      leaves.setColorAt(
        i * 5 + j,
        new THREE.Color().setHSL(0.24 + tint * 0.07, 0.44, 0.12 + tint * 0.11),
      );
    }
  }
  dummy.rotation.set(0, 0, 0);
  for (let i = 0; i < 25; i++) {
    const height = 22 + 48 * visualNoise(i, 56);
    dummy.scale.set(9 + 10 * visualNoise(i, 37), height, 12 + 15 * visualNoise(i, 47));
    dummy.position.set(-180 + i * 15, height / 2, 184 + 25 * visualNoise(i, 23));
    dummy.rotation.y = 0;
    dummy.updateMatrix();
    buildings.setMatrixAt(i, dummy.matrix);
    buildings.setColorAt(i, new THREE.Color().setHSL(0.57, 0.07, 0.4 + visualNoise(i, 28) * 0.25));
  }
  group.add(trunks, leaves, buildings);
  return buildings.material;
}
