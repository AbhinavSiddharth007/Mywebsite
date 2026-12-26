import * as THREE from "three";
import { initStoryScene } from "./scene.js";

// Footer year
document.getElementById("year").textContent = new Date().getFullYear();

// Theme toggle, remembers the choice in localStorage
const root = document.documentElement;
const toggle = document.getElementById("theme-toggle");

function applyTheme(theme) {
  root.setAttribute("data-theme", theme);
  toggle.textContent = theme === "dark" ? "Light" : "Dark";
}

applyTheme(localStorage.getItem("theme") || "dark");

toggle.addEventListener("click", () => {
  const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
  localStorage.setItem("theme", next);
  applyTheme(next);
});

// Hero 3D scene: a slowly rotating wireframe shape
const container = document.getElementById("hero-canvas");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function initScene() {
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.z = 4;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  const geometry = new THREE.IcosahedronGeometry(1.4, 1);
  const material = new THREE.MeshBasicMaterial({
    color: 0x6c8cff,
    wireframe: true,
  });
  const core = new THREE.Mesh(geometry, material);
  scene.add(core);

  const inner = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55),
    new THREE.MeshBasicMaterial({ color: 0x47d4b0 })
  );
  scene.add(inner);

  function resize() {
    const { clientWidth: w, clientHeight: h } = container;
    renderer.setSize(w, h, false);
    camera.aspect = w / h || 1;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize);

  function render(time) {
    if (!reduceMotion) {
      core.rotation.x = time * 0.0002;
      core.rotation.y = time * 0.0003;
      inner.rotation.y = -time * 0.0005;
    }
    renderer.render(scene, camera);
  }

  if (reduceMotion) {
    render(0);
  } else {
    renderer.setAnimationLoop(render);
  }
}

if (container && THREE.WebGLRenderer) {
  try {
    initScene();
  } catch (err) {
    // WebGL unavailable: leave the empty frame in place
    console.warn("3D hero disabled:", err);
  }
}

// Full-page background and the cricket and car scroll story
try {
  initStoryScene();
} catch (err) {
  console.warn("Background scene disabled:", err);
}
