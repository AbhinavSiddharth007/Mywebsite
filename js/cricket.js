import * as THREE from "three";
import { GROUND_Y, seg, easeInOut, lerp, buildFigure, makeGrainTexture } from "./stage.js";

// Cricket scene: bowler delivers, batsman drives, the ball goes for six.
// Driven entirely by scroll progress p (0..1).

const BAT_X = -4.0; // batsman's position
const PIVOT_X = BAT_X + 0.2; // bat pivots at the hands
const PIVOT_Y = GROUND_Y + 1.05;
const RELEASE = { x: -9.4, y: GROUND_Y + 1.4 };
const CONTACT = { x: PIVOT_X + 1.0, y: PIVOT_Y };
const HIT_P = 0.22; // scroll progress at which bat meets ball

// Ball position at scroll progress p, shared by the ball and its trail
function ballAt(p) {
  if (p < HIT_P) {
    const t = seg(p, 0.03, HIT_P);
    return {
      x: lerp(RELEASE.x, CONTACT.x, t),
      y: lerp(RELEASE.y, CONTACT.y, t) + Math.sin(Math.PI * t) * 0.35,
    };
  }
  const tb = (p - HIT_P) / 0.14;
  return { x: CONTACT.x + 17 * tb, y: CONTACT.y + 7 * tb - 6 * tb * tb };
}

// Cricket bat: a shaped willow blade extruded thin, with a cork-grip handle
function buildBat() {
  const pivot = new THREE.Group();
  const blade = new THREE.Shape();
  blade.moveTo(-0.07, 0.35);
  blade.lineTo(-0.1, 0.55);
  blade.quadraticCurveTo(-0.12, 0.8, -0.09, 1.05);
  blade.quadraticCurveTo(-0.06, 1.28, 0, 1.32);
  blade.quadraticCurveTo(0.06, 1.28, 0.09, 1.05);
  blade.quadraticCurveTo(0.12, 0.8, 0.1, 0.55);
  blade.lineTo(0.07, 0.35);
  const bladeMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(blade, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 }).translate(0, 0, -0.025),
    new THREE.MeshStandardMaterial({ color: 0xe2c08a, roughness: 0.6 })
  );
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.4, 16),
    new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.5 })
  );
  handle.position.y = 0.18;
  pivot.add(bladeMesh, handle);
  return pivot;
}

export function createCricket() {
  const group = new THREE.Group();

  // Pitch: a lit strip of dry turf
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 0.9).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0xd4bc8a,
      map: makeGrainTexture(6, 1, 0.2),
      roughness: 0.95,
    })
  );
  pitch.position.set(-6.5, GROUND_Y + 0.01, 0);
  pitch.userData.receive = true;
  group.add(pitch);

  // Stumps and bails behind the batsman
  const stumpMat = new THREE.MeshStandardMaterial({ color: 0xf5efe2, roughness: 0.4 });
  for (const dz of [-0.12, 0, 0.12]) {
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.7, 12), stumpMat);
    stump.position.set(-4.8, GROUND_Y + 0.35, dz);
    group.add(stump);
  }
  const bail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 10).rotateX(Math.PI / 2), stumpMat);
  bail.position.set(-4.8, GROUND_Y + 0.71, 0);
  group.add(bail);

  // Bowler and batsman, each with a soft shadow
  const bowler = buildFigure(0x3a4a5c);
  bowler.position.set(-9.6, GROUND_Y, 0);
  group.add(bowler);

  const batsman = buildFigure(0xffffff);
  batsman.position.set(BAT_X, GROUND_Y, 0);
  group.add(batsman);

  const bat = buildBat();
  bat.position.set(PIVOT_X, PIVOT_Y, 0);
  group.add(bat);

  // Ball: deep red leather with a white seam, spinning as it travels
  const ball = new THREE.Group();
  const leather = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 32, 24),
    new THREE.MeshStandardMaterial({ color: 0xa8221c, roughness: 0.45 })
  );
  const seam = new THREE.Mesh(
    new THREE.TorusGeometry(0.121, 0.008, 8, 64),
    new THREE.MeshStandardMaterial({ color: 0xf7f2ea, roughness: 0.6 })
  );
  seam.rotation.set(0.5, 0, 0.7);
  ball.add(leather, seam);
  group.add(ball);

  // Soft fading trail behind the ball
  const trail = [0.3, 0.16, 0.07].map((opacity, i) => {
    const ghost = new THREE.Mesh(
      new THREE.SphereGeometry(0.12 * (0.9 - i * 0.12), 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xff6a5c, transparent: true, opacity, depthWrite: false })
    );
    ghost.userData.noShadow = true;
    group.add(ghost);
    return ghost;
  });

  // Small, restrained spark burst on contact
  const SPARKS = 24;
  const sparkPos = new Float32Array(SPARKS * 3);
  const sparkVel = new Float32Array(SPARKS * 2);
  for (let i = 0; i < SPARKS; i++) {
    sparkVel[i * 2] = 0.6 + Math.random() * 2.6;
    sparkVel[i * 2 + 1] = -0.5 + Math.random() * 3.2;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({
    color: 0xfff1d0,
    size: 0.055,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.visible = false;
  group.add(sparks);

  // p: scroll progress. onStage: whether the story is on screen.
  function update(p, onStage) {
    group.visible = onStage && p < 0.46;
    if (!group.visible) return;

    // Bat: raised back, a fluid drive through the ball, then a full follow-through
    let angle;
    if (p < 0.12) {
      angle = 0.7;
    } else if (p < HIT_P) {
      angle = lerp(0.7, -Math.PI / 2, easeInOut(seg(p, 0.12, HIT_P)));
    } else {
      angle = lerp(-Math.PI / 2, -2.3, easeInOut(seg(p, HIT_P, 0.3)));
    }
    bat.rotation.z = angle;

    // Ball and its trail
    const b = ballAt(p);
    ball.position.set(b.x, b.y, 0);
    ball.rotation.z = p * 60;
    ball.visible = p < 0.42 && (p >= HIT_P || p > 0.02) && b.x < 9.5;
    trail.forEach((ghost, i) => {
      const lag = (i + 1) * 0.004;
      const past = ballAt(p - lag);
      ghost.position.set(past.x, past.y, 0);
      ghost.visible = ball.visible && p - lag > 0.03;
    });

    // Spark burst right after contact
    const st = (p - HIT_P) / 0.12;
    sparks.visible = st > 0 && st < 1;
    if (sparks.visible) {
      for (let i = 0; i < SPARKS; i++) {
        sparkPos[i * 3] = CONTACT.x + sparkVel[i * 2] * st;
        sparkPos[i * 3 + 1] = CONTACT.y + sparkVel[i * 2 + 1] * st - 2.2 * st * st;
        sparkPos[i * 3 + 2] = 0.05;
      }
      sparkGeo.attributes.position.needsUpdate = true;
      sparkMat.opacity = 1 - st;
    }
  }

  return { group, update };
}
