import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { createBackground, makeSkyTexture } from "./background.js";
import { createCricket } from "./cricket.js";
import { createCar } from "./car.js";
import { GROUND_Y, clamp01, makeGrainTexture } from "./stage.js";

// Film look: edge colour fringing, a soft colour grade, vignette and animated grain
const FilmShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGrain: { value: 0.03 },
    uVignette: { value: 0.5 },
    uAberration: { value: 0.0018 },
    uResolution: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrain;
    uniform float uVignette;
    uniform float uAberration;
    uniform vec2 uResolution;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 dir = vUv - 0.5;
      float d = length(dir);

      // Lens fringing that grows toward the edges
      vec2 off = dir * uAberration * d * 4.0;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;

      // Soft colour grade: cool shadows, warm highlights, slightly lifted blacks
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col * vec3(0.95, 1.0, 1.06), col * vec3(1.05, 1.0, 0.93), smoothstep(0.0, 1.0, l));
      col = col * 0.97 + 0.012;

      // Vignette
      col *= 1.0 - smoothstep(0.3, 0.9, d) * uVignette;

      // Film grain
      float g = rand(vUv * uResolution + fract(uTime * 7.0) * 113.0) - 0.5;
      col += g * uGrain;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

// Fades an element in over [a, b], holds, then out over [c, d]
function fade(p, a, b, c, d) {
  if (p <= a || p >= d) return 0;
  if (p < b) return (p - a) / (b - a);
  if (p <= c) return 1;
  return (d - p) / (d - c);
}

// Marks meshes for shadows: most cast, pitch and road only receive
function prepareShadows(root) {
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noShadow) return;
    if (o.userData.receive) o.receiveShadow = true;
    else o.castShadow = true;
  });
}

// One fixed WebGL canvas behind the page. The cricket and car scenes
// play out as the user scrolls through the #story section.
export function initStoryScene() {
  const canvas = document.getElementById("bg-canvas");
  const story = document.getElementById("story");
  if (!canvas || !story) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pixelRatio = Math.min(window.devicePixelRatio, 2);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);

  // Deep navy backdrop like the Utsubo scene. The depth fog fades the far distance into it.
  const skyColor = new THREE.Color(0x06182e);
  renderer.setClearColor(skyColor, 1);
  scene.background = makeSkyTexture();
  scene.fog = new THREE.Fog(skyColor, 10, 42);

  // Studio lighting: a key light that casts soft shadows, a cool fill, and a rim light.
  // The room environment gives the car paint realistic reflections.
  // The room environment is very bright, so it is kept low for the whole scene
  // and only the car's paint and rims get full reflections (set below).
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTexture;
  scene.environmentIntensity = 0.12;

  const key = new THREE.DirectionalLight(0xfff4e6, 1.6);
  key.position.set(-4, 6, 8);
  key.target.position.set(0, GROUND_Y, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 5, bottom: -4, near: 1, far: 30 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  const fill = new THREE.HemisphereLight(0xdfe6ff, 0x141820, 0.6);
  const rim = new THREE.DirectionalLight(0x9ec3ff, 0.8);
  rim.position.set(6, 3, -6);
  scene.add(key, key.target, fill, rim);

  const background = createBackground();
  const cricket = createCricket();
  const car = createCar();
  prepareShadows(cricket.group);
  prepareShadows(car.group);

  // Glossy car parts reflect the studio room at full strength
  car.group.traverse((o) => {
    const m = o.material;
    if (o.isMesh && m && (m.isMeshPhysicalMaterial || m.metalness > 0.5)) {
      m.envMap = envTexture;
      m.envMapIntensity = 0.9;
      m.needsUpdate = true;
    }
  });

  // Asphalt-like ground: opaque, so it catches shadows and fades into the fog
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 90).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x0b1a2c,
      map: makeGrainTexture(16, 4, 0.3),
      roughness: 1,
      envMapIntensity: 0.12, // the studio reflections are for the car paint, not the ground
    })
  );
  ground.position.y = GROUND_Y;
  ground.receiveShadow = true;

  scene.add(background.group, ground, cricket.group, car.group);

  // Post-processing: bloom for highlights, then the film grade
  // Multisampled target keeps edges smooth now that the composer draws the frame
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(pixelRatio);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.12, 0.35, 0.95);
  composer.addPass(bloom);
  const film = new ShaderPass(FilmShader);
  composer.addPass(film);
  composer.addPass(new OutputPass());

  const captions = {
    hint: document.getElementById("cap-hint"),
    cricket: document.getElementById("cap-cricket"),
    six: document.getElementById("cap-six"),
    car: document.getElementById("cap-car"),
    arrive: document.getElementById("cap-arrive"),
  };

  let progress = 0; // 0 when the story starts at the top of the screen, 1 at its end
  let onStage = false; // true while any part of the story is on screen
  let boost = 0; // extra warp speed from scrolling
  let lastY = window.scrollY;
  let pointerX = 0;
  let pointerY = 0;

  function measure() {
    const rect = story.getBoundingClientRect();
    const range = rect.height - window.innerHeight;
    progress = range > 0 ? clamp01(-rect.top / range) : 0;
    onStage = rect.top < window.innerHeight && rect.bottom > 0;
  }

  window.addEventListener(
    "scroll",
    () => {
      boost = Math.min(boost + Math.abs(window.scrollY - lastY) * 0.02, 4);
      lastY = window.scrollY;
      measure();
    },
    { passive: true }
  );

  window.addEventListener("pointermove", (e) => {
    pointerX = (e.clientX / window.innerWidth) * 2 - 1;
    pointerY = (e.clientY / window.innerHeight) * 2 - 1;
  });

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    film.uniforms.uResolution.value.set(w * pixelRatio, h * pixelRatio);
    camera.aspect = w / h;
    // Pull the camera back on narrow screens so the scene still fits
    camera.position.z = 11 + Math.max(0, 1.2 - camera.aspect) * 9;
    camera.updateProjectionMatrix();
    measure();
  }
  window.addEventListener("resize", resize);
  resize();

  function updateCaptions(p) {
    captions.hint.style.opacity = 1 - fade(p, 0, 0.04, 0.04, 0.08);
    captions.cricket.style.opacity = fade(p, 0.0, 0.05, 0.14, 0.2);

    const six = fade(p, 0.24, 0.28, 0.36, 0.44);
    captions.six.style.opacity = six;
    captions.six.style.transform = `translate(-50%, -50%) scale(${0.6 + 0.4 * six})`;

    captions.car.style.opacity = fade(p, 0.5, 0.56, 0.7, 0.76);
    captions.arrive.style.opacity = fade(p, 0.92, 0.98, 1.1, 1.1);
  }

  const frame = (now) => {
    const time = reduceMotion ? 0 : now / 1000;
    boost *= 0.92;

    background.update(time, boost, reduceMotion);
    cricket.update(progress, onStage);
    car.update(progress, time, onStage);

    // Gentle camera drift toward the pointer
    camera.position.x += (pointerX * 0.6 - camera.position.x) * 0.04;
    camera.position.y += (1.6 + pointerY * 0.3 - camera.position.y) * 0.04;
    camera.lookAt(0, GROUND_Y + 1.4, 0);

    film.uniforms.uTime.value = time;
    composer.render();
    updateCaptions(progress);
  };

  renderer.setAnimationLoop(frame);
}
