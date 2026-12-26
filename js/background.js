import * as THREE from "three";

// Background in the style of the Utsubo landing scene: a deep navy gradient,
// with soft dust particles drifting at different depths. The near dust is crisp,
// the far dust is large and blurred, which gives a bokeh depth-of-field feel.

// Vertical navy gradient used as the scene backdrop
export function makeSkyTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "#0b2a4a");
  grad.addColorStop(0.45, "#06182e");
  grad.addColorStop(1, "#010508");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft round sprite so each mote looks like an out-of-focus light
function makeSoftDot() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.3, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Each band is one particle size. Small motes sit close to the camera, big ones far away.
const BANDS = [
  { size: 0.05, count: 600, z: [-2, 5], opacity: 0.6 },
  { size: 0.09, count: 400, z: [-6, 2], opacity: 0.5 },
  { size: 0.16, count: 260, z: [-12, -2], opacity: 0.4 },
  { size: 0.4, count: 140, z: [-20, -8], opacity: 0.22 },
  { size: 1.0, count: 60, z: [-32, -16], opacity: 0.12 },
];

export function createBackground() {
  const group = new THREE.Group();
  const dot = makeSoftDot();
  const bands = [];

  for (const band of BANDS) {
    const positions = new Float32Array(band.count * 3);
    for (let i = 0; i < band.count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 70;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 40;
      positions[i * 3 + 2] = band.z[0] + Math.random() * (band.z[1] - band.z[0]);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        map: dot,
        size: band.size,
        sizeAttenuation: true,
        color: 0xdbe8ff,
        transparent: true,
        opacity: band.opacity,
        depthWrite: false,
      })
    );
    group.add(points);
    bands.push({ positions, count: band.count, speed: 0.12 + band.size * 0.15 });
  }

  let lastTime = 0;

  // time: seconds. boost: extra drift from scrolling. frozen: reduced motion.
  function update(time, boost, frozen) {
    const dt = Math.min(Math.max(time - lastTime, 0), 0.1);
    lastTime = time;
    const speed = frozen ? 0 : 1 + boost * 2;

    // Dust drifts slowly upward and wraps around, so the field never empties
    bands.forEach((band, b) => {
      const pos = band.positions;
      for (let i = 0; i < band.count; i++) {
        const iy = i * 3 + 1;
        pos[iy] += band.speed * speed * dt;
        if (pos[iy] > 20) pos[iy] -= 40;
      }
      group.children[b].geometry.attributes.position.needsUpdate = true;
    });
  }

  return { group, update };
}
