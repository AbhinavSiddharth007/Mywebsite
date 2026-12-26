import * as THREE from "three";

// Shared helpers for the scroll-driven 3D story.

export const GROUND_Y = -1.2;

export const clamp01 = (t) => Math.min(1, Math.max(0, t));

// Progress of p through the window [a, b], clamped to 0..1
export const seg = (p, a, b) => clamp01((p - a) / (b - a));

// Smooth acceleration and deceleration, the easing used across the story
export const easeInOut = (t) => t * t * (3 - 2 * t);

export const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);

export const lerp = (a, b, t) => a + (b - a) * t;

// Procedural grain texture, used for asphalt and turf so surfaces are not flat colour.
// Tiles across the surface, so the repeat count sets the grain size.
export function makeGrainTexture(repeatX, repeatY, contrast = 0.25) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = 255 * (1 - contrast + Math.random() * contrast);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Simple figure: legs, torso and head. Origin is at ground level.
export function buildFigure(shirtHex) {
  const figure = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2f4, roughness: 0.7 });
  const shirt = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.6 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xe8b890, roughness: 0.5 });

  for (const dx of [-0.1, 0.1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.42, 4, 10), white);
    leg.position.set(dx, 0.28, 0);
    figure.add(leg);
  }

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.6, 4, 12), shirt);
  torso.position.y = 0.95;
  figure.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 24, 18), skin);
  head.position.y = 1.6;
  figure.add(head);

  return figure;
}
