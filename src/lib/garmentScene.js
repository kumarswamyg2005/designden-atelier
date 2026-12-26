// The 3D garment, without React: one scene that is changed in place, never reloaded for a new colour.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { DecalGeometry } from "three/examples/jsm/geometries/DecalGeometry.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { inkOn } from "./garments";

const HEIGHT = 1.8;
const VIEWS = { front: 0, side: Math.PI / 2, back: Math.PI };
const PRINTS = ["Solid", "Striped", "Checked", "Dotted"];
const WOVEN = { "All over": 1, Fade: 2, Repeat: 3 }; // artwork that is part of the cloth; the rest is printed on it
const CLOTH = {
  Cotton: { roughness: 1, shine: 0.12, sheen: 0.08, weave: 0.05, twill: 0 },
  Linen: { roughness: 1, shine: 0.12, sheen: 0.05, weave: 0.16, twill: 0 },
  Silk: { roughness: 0.36, shine: 0.9, sheen: 0.5, weave: 0, twill: 0 },
  Polyester: { roughness: 0.6, shine: 0.5, sheen: 0.15, weave: 0.02, twill: 0 },
  Wool: { roughness: 1, shine: 0.08, sheen: 0.35, weave: 0.2, twill: 0 },
  Denim: { roughness: 1, shine: 0.12, sheen: 0.02, weave: 0.2, twill: 1 },
};

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const textures = new THREE.TextureLoader();

/**
 * Prints, weave and all-over artwork are drawn from position in space, so they need no texture layout from the model.
 * All-over artwork is laid out as a cutter would: one panel for the front, one for the back, joined at the sides.
 */
const clothMaterial = (uniforms, normalMap) => {
  const material = new THREE.MeshPhysicalMaterial({ normalMap, side: THREE.DoubleSide, sheenRoughness: 0.6 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSpot; varying vec3 vFacing;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xyz; vFacing = mat3(modelMatrix) * normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vSpot; varying vec3 vFacing;
        uniform int uPrint; uniform vec3 uInk; uniform float uWeave; uniform float uTwill;
        uniform sampler2D uArt; uniform int uArtMode; uniform vec2 uArtSize; uniform vec2 uArtFade;
        vec4 artAt(vec2 at) {
          vec2 uv = at / uArtSize + 0.5;
          vec2 dx = dFdx(uv), dy = dFdy(uv);
          if (uArtMode == 3) uv.y += 0.5 * mod(floor(uv.x), 2.0); // half a step down in every other row, as wallpaper is hung
          return textureGrad(uArt, uv, dx, dy);
        }
        float band(float x, float width) { float f = abs(fract(x) - 0.5) * 2.0; float e = fwidth(x) * 2.0; return 1.0 - smoothstep(width - e, width + e, f); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec2 cloth = abs(vFacing.x) > abs(vFacing.z) * 1.4 ? vSpot.zy : vSpot.xy;
        float ink = 0.0;
        if (uPrint == 1) ink = band(cloth.y * 13.0, 0.3);
        if (uPrint == 2) ink = (band(cloth.x * 9.0, 0.42) + band(cloth.y * 9.0, 0.42)) * 0.45;
        if (uPrint == 3) { vec2 cell = cloth * 15.0; cell.x += 0.5 * mod(floor(cell.y), 2.0); float d = length(fract(cell) - 0.5); ink = 1.0 - smoothstep(0.17, 0.17 + fwidth(cell.y), d); }
        diffuseColor.rgb = mix(diffuseColor.rgb, uInk, ink * 0.88);
        if (uArtMode > 0) {
          vec3 facing = normalize(vFacing);
          vec4 panel = artAt(vec2(facing.z < 0.0 ? -vSpot.x : vSpot.x, vSpot.y));
          vec4 edge = artAt(vec2(sign(facing.x) * 0.3 - vSpot.z * sign(facing.x), vSpot.y));
          vec4 art = mix(panel, edge, smoothstep(0.72, 0.9, abs(facing.x)));
          if (uArtMode == 2) art.a *= smoothstep(uArtFade.x, uArtFade.y, vSpot.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, art.rgb, art.a);
        }
        // Threads: over and under for a plain weave, diagonal for twill. They fade out before they could shimmer.
        vec2 warp = cloth * 85.0;
        float plain = sin(warp.x * 6.2831) * sin(warp.y * 6.2831) + 0.4 * sin(warp.y * 1.7);
        float thread = mix(plain, sin((warp.x + warp.y) * 6.2831), uTwill);
        diffuseColor.rgb *= 1.0 + uWeave * thread * (1.0 - smoothstep(0.25, 0.6, max(fwidth(warp.x), fwidth(warp.y))));`);
  };
  return material;
};

/** Lettering with a rim of the cloth's own colour, so it reads on top of a print. */
const letteringTexture = (text, ink, cloth) => {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const font = '600 120px "Fraunces Variable", Georgia, serif';
  context.font = font;
  canvas.width = Math.min(Math.ceil(context.measureText(text).width) + 40, 2048);
  canvas.height = 170;
  context.font = font;
  context.fillStyle = ink;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.strokeStyle = cloth;
  context.lineWidth = 34;
  context.lineJoin = "round";
  context.strokeText(text, canvas.width / 2, 88, canvas.width - 20);
  context.fillText(text, canvas.width / 2, 88, canvas.width - 20);
  const texture = new THREE.CanvasTexture(canvas);
  return { texture, ratio: canvas.height / canvas.width };
};

const softShadow = () => {
  const canvas = Object.assign(document.createElement("canvas"), { width: 256, height: 256 });
  const context = canvas.getContext("2d");
  const fade = context.createRadialGradient(128, 128, 8, 128, 128, 126);
  fade.addColorStop(0, "rgb(28 27 25 / 0.42)");
  fade.addColorStop(0.45, "rgb(28 27 25 / 0.16)");
  fade.addColorStop(1, "rgb(28 27 25 / 0)");
  context.fillStyle = fade;
  context.fillRect(0, 0, 256, 256);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  return shadow;
};

const dispose = (object) =>
  object?.traverse((child) => {
    child.geometry?.dispose();
    for (const material of [child.material].flat().filter(Boolean)) {
      material.map?.dispose();
      material.normalMap?.dispose();
      material.dispose();
    }
  });

export function createGarmentScene(host, { still = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  // No tone mapping: it would shift dark colours away from the swatch the customer picked
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const room = new THREE.PMREMGenerator(renderer);
  scene.environment = room.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;
  room.dispose();

  const light = (intensity, x, y, z) => {
    const lamp = new THREE.DirectionalLight(0xffffff, intensity);
    lamp.position.set(x, y, z);
    scene.add(lamp);
    return lamp;
  };
  const key = light(1.65, -2.2, 2.6, 3);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 6;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -1.3, right: 1.3, top: 1.3, bottom: -1.3, near: 1, far: 8 });
  light(0.35, 3, 0.6, 2);
  light(0.7, 0.8, 2, -3);

  const shadow = softShadow();
  scene.add(shadow);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, enablePan: false, minPolarAngle: 0.9, maxPolarAngle: 1.75, enableZoom: !still, zoomSpeed: 0.6 });
  // Leave vertical swipes to the page, so the garment never traps a phone's scroll
  renderer.domElement.style.touchAction = "pan-y";

  const uniforms = { uPrint: { value: 0 }, uInk: { value: new THREE.Color() }, uWeave: { value: 0 }, uTwill: { value: 0 }, uArt: { value: null }, uArtMode: { value: 0 }, uArtSize: { value: new THREE.Vector2(1, 1) }, uArtFade: { value: new THREE.Vector2() } };
  let garment = null; // { root, meshes, box, spec }
  let artwork = null;
  let look = {};
  let distance = 4.6;
  let turnTo = null;
  let dirty = true;
  let frame = 0;
  let gone = false;
  let artRun = 0;
  let loadRun = 0;

  const placeCamera = (angle) => {
    camera.position.set(Math.sin(angle) * distance, 0.12, Math.cos(angle) * distance);
    controls.target.set(0, 0, 0);
    controls.update();
    dirty = true;
  };

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    // Fit the garment's height, or its width when the frame is narrow
    const fit = Math.tan((camera.fov * Math.PI) / 360);
    const size = garment ? garment.box.getSize(new THREE.Vector3()) : new THREE.Vector3(1.5, HEIGHT, 0.5);
    distance = Math.max(size.y * 1.24, (Math.max(size.x, size.z) * 1.14) / camera.aspect) / 2 / fit + size.z / 2;
    controls.minDistance = distance * 0.45;
    controls.maxDistance = distance * 1.15;
    camera.updateProjectionMatrix();
    placeCamera(controls.getAzimuthalAngle());
  };
  const watcher = new ResizeObserver(resize);
  watcher.observe(host);

  let onScreen = true;
  const seen = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; });
  seen.observe(host);

  controls.addEventListener("change", () => { dirty = true; });
  controls.addEventListener("start", () => { turnTo = null; });

  const tick = () => {
    frame = requestAnimationFrame(tick);
    if (!onScreen) return;
    if (turnTo !== null) {
      const angle = controls.getAzimuthalAngle();
      const gap = Math.atan2(Math.sin(turnTo - angle), Math.cos(turnTo - angle));
      const step = Math.abs(gap) < 0.01 ? gap : gap * 0.14;
      placeCamera(angle + step);
      if (step === gap) turnTo = null;
    } else controls.update();
    if (dirty) renderer.render(scene, camera);
    dirty = false;
  };
  tick();

  const clearArtwork = () => {
    uniforms.uArtMode.value = 0;
    uniforms.uArt.value?.dispose();
    uniforms.uArt.value = null;
    if (!artwork) return;
    scene.remove(artwork);
    dispose(artwork);
    artwork = null;
  };

  /** Weave a picture into the whole garment. */
  const weave = (texture, mode) => {
    const { min, max } = garment.box;
    const tall = max.y - min.y;
    const ratio = texture.image.width / texture.image.height;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    // Mirrored at its edges, so that it carries on over the sleeves without a hard join
    texture.wrapS = texture.wrapT = mode === WOVEN.Repeat ? THREE.RepeatWrapping : THREE.MirroredRepeatWrapping;
    const width = mode === WOVEN.Repeat ? 0.27 : Math.max(tall * ratio, 1.05);
    uniforms.uArtSize.value.set(width, width / ratio);
    uniforms.uArtFade.value.set(min.y + tall * 0.1, min.y + tall * 0.55);
    uniforms.uArt.value = texture;
    uniforms.uArtMode.value = mode;
  };

  /** Lay a picture on the front or back, following the cloth. `at` is a share of the garment's height from the hem. */
  const decal = (texture, width, height, at, onBack) => {
    const { box, meshes } = garment;
    const y = box.min.y + (box.max.y - box.min.y) * at;
    const ray = new THREE.Raycaster(new THREE.Vector3(0, y, onBack ? -5 : 5), new THREE.Vector3(0, 0, onBack ? 1 : -1));
    const [hit] = ray.intersectObjects(meshes);
    if (!hit) return;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const material = new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.85, depthWrite: false, side: THREE.DoubleSide, // some models have panels that face inwards
      polygonOffset: true, polygonOffsetFactor: -6 });
    for (const mesh of meshes) {
      const geometry = new DecalGeometry(mesh, hit.point, new THREE.Euler(0, onBack ? Math.PI : 0, 0), new THREE.Vector3(width, height, 0.34));
      if (geometry.attributes.position.count) {
        const patch = new THREE.Mesh(geometry, material);
        patch.receiveShadow = true;
        artwork.add(patch);
      }
    }
  };

  const drawArtwork = async () => {
    const run = ++artRun;
    const { graphic, placement, text, color } = look;
    let picture = null;
    if (graphic) picture = await textures.loadAsync(graphic).catch(() => null);
    if (text) await document.fonts?.load('600 120px "Fraunces Variable"').catch(() => {});
    if (gone || run !== artRun || !garment) return picture?.dispose();
    clearArtwork();
    artwork = new THREE.Group();
    scene.add(artwork);
    const { chest, art } = garment.spec;
    const tall = garment.box.max.y - garment.box.min.y;
    const width = (garment.box.max.x - garment.box.min.x) * art;
    let below = chest;
    if (picture && WOVEN[placement]) weave(picture, WOVEN[placement]);
    else if (picture) {
      const onBack = placement === "Back";
      const height = Math.min(width * (picture.image.height / picture.image.width), width * 1.35);
      decal(picture, height * (picture.image.width / picture.image.height), height, chest, onBack);
      if (!onBack) below = chest - (height / 2 + width * 0.16) / tall;
    }
    if (text) {
      const { texture, ratio } = letteringTexture(text, inkOn(color), color);
      const wide = Math.min(width * 1.35, (width * (below === chest ? 0.42 : 0.24)) / ratio);
      decal(texture, wide, wide * ratio, below);
    }
    dirty = true;
  };

  const dress = () => {
    const { color = "#F2EFE8", fabric = "Cotton", print = "Solid" } = look;
    const cloth = CLOTH[fabric] || CLOTH.Cotton;
    uniforms.uPrint.value = Math.max(PRINTS.indexOf(print), 0);
    uniforms.uInk.value.setStyle(inkOn(color).replace(/ /g, ", "));
    uniforms.uWeave.value = cloth.weave;
    uniforms.uTwill.value = cloth.twill;
    for (const { material } of garment?.meshes || []) {
      material.color.set(color);
      material.roughness = cloth.roughness;
      material.specularIntensity = cloth.shine;
      material.sheen = cloth.sheen;
      material.sheenColor.set(color).lerp(new THREE.Color(0xffffff), 0.35);
    }
    dirty = true;
  };

  return {
    /** Load a garment. Resolves when it is on screen; rejects when it cannot be loaded. */
    async load(spec, onProgress) {
      const run = ++loadRun;
      const { scene: root } = await loader.loadAsync(`/models/web/${spec.model}.glb`, (event) => event.total && onProgress?.(Math.round((event.loaded / event.total) * 100)));
      if (gone || run !== loadRun) return dispose(root); // another garment was chosen meanwhile
      if (garment) {
        scene.remove(garment.root);
        dispose(garment.root);
      }
      root.rotation.y = spec.turn || 0;
      const box = new THREE.Box3().setFromObject(root);
      root.scale.multiplyScalar(HEIGHT / (box.max.y - box.min.y));
      box.setFromObject(root);
      root.position.sub(box.getCenter(new THREE.Vector3()));
      root.updateMatrixWorld(true);
      box.setFromObject(root);
      const meshes = [];
      root.traverse((child) => {
        if (!child.isMesh) return;
        const old = child.material;
        child.material = clothMaterial(uniforms, old.normalMap);
        old.map?.dispose();
        old.dispose();
        child.castShadow = true;
        child.receiveShadow = true;
        meshes.push(child);
      });
      garment = { root, meshes, box, spec };
      scene.add(root);
      const size = box.getSize(new THREE.Vector3());
      shadow.position.y = box.min.y - 0.02;
      shadow.scale.set(size.x * 1.25, Math.max(size.z * 1.5, 0.55), 1);
      dress();
      resize();
      placeCamera(look.graphic && look.placement === "Back" ? VIEWS.back : VIEWS.front);
      await drawArtwork();
    },
    /** Change colour, fabric, print, graphic (an image address) or text. */
    show(next) {
      const before = look;
      look = next;
      dress();
      if (["graphic", "placement", "text", "color"].some((field) => before[field] !== next[field])) drawArtwork();
    },
    turn(view) {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) placeCamera(VIEWS[view]);
      else turnTo = VIEWS[view];
    },
    nudge(angle) { placeCamera(controls.getAzimuthalAngle() + angle); },
    /** A small picture for the cart and the order, from the side the artwork is on. */
    capture() {
      if (!garment) return null;
      const angle = controls.getAzimuthalAngle();
      placeCamera(look.graphic && look.placement === "Back" ? VIEWS.back : VIEWS.front);
      renderer.render(scene, camera);
      const { width, height } = renderer.domElement;
      const picture = Object.assign(document.createElement("canvas"), { width: 480, height: 600 });
      const context = picture.getContext("2d");
      context.fillStyle = "#e9e4d8";
      context.fillRect(0, 0, 480, 600);
      const scale = Math.max(480 / width, 600 / height);
      context.drawImage(renderer.domElement, (480 - width * scale) / 2, (600 - height * scale) / 2, width * scale, height * scale);
      placeCamera(angle);
      return picture.toDataURL("image/jpeg", 0.85);
    },
    destroy() {
      gone = true;
      cancelAnimationFrame(frame);
      watcher.disconnect();
      seen.disconnect();
      controls.dispose();
      artRun += 1;
      clearArtwork();
      dispose(scene);
      scene.environment?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
