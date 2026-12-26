import * as THREE from "three";
import { GROUND_Y, seg, easeInOut, easeOut, lerp, buildFigure, makeGrainTexture } from "./stage.js";

// Car scene: a driver walks over and gets in, the engine starts,
// then the car glides sideways to a new location marked by a flag.
// Driven entirely by scroll progress p (0..1).

const START_X = -3.0;
const END_X = 4.6;
const FLAG_X = 6.9;
const WHEEL_RADIUS = 0.32;
const PERIOD = 28; // road dashes repeat across this width
const DASH_COUNT = 14;
const BODY_DEPTH = 1.1;
const GREENHOUSE_DEPTH = 0.9;

// Extrude a side-profile outline into a solid with rounded edges
function extrudeProfile(points, depth, bevel) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (const pt of points.slice(1)) {
    if (pt.length === 2) shape.lineTo(pt[0], pt[1]);
    else shape.quadraticCurveTo(pt[0], pt[1], pt[2], pt[3]);
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 5,
    curveSegments: 28,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

export function createCar() {
  const group = new THREE.Group();

  // Road with moving dashes
  const roadGroup = new THREE.Group();
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(PERIOD, 2.6).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x2a2e37,
      map: makeGrainTexture(14, 2, 0.35),
      roughness: 0.92,
      metalness: 0,
    })
  );
  road.position.y = GROUND_Y + 0.01;
  road.userData.receive = true; // takes the car's shadow, does not cast one
  roadGroup.add(road);

  const dashGeo = new THREE.BoxGeometry(0.9, 0.02, 0.08);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xe9e9ee });
  const dashes = [];
  for (let i = 0; i < DASH_COUNT; i++) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.position.y = GROUND_Y + 0.025;
    roadGroup.add(dash);
    dashes.push(dash);
  }
  group.add(roadGroup);

  // Car: root moves along x, body wrapper jitters while the engine runs
  const car = new THREE.Group();
  car.position.set(START_X, GROUND_Y, 0);
  const body = new THREE.Group();
  car.add(body);

  // Glossy silver paint with a clear coat, glass cabin
  const paint = new THREE.MeshPhysicalMaterial({
    color: 0xc4c9d2,
    metalness: 0.75,
    roughness: 0.28,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x0b0f16,
    metalness: 0.2,
    roughness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
  });

  // Lower body: sleek side profile with a low nose and sloping tail
  const bodyGeo = extrudeProfile(
    [
      [-1.3, 0.32],
      [-1.32, 0.7],
      [-1.3, 0.9, -1.05, 0.96],
      [0.55, 0.98],
      [0.92, 0.96, 1.2, 0.86],
      [1.3, 0.8, 1.32, 0.62],
      [1.32, 0.42],
      [1.3, 0.3, 1.1, 0.3],
    ],
    BODY_DEPTH,
    0.06
  );
  body.add(new THREE.Mesh(bodyGeo, paint));

  // Cabin: the greenhouse with its glass windows, sitting on the beltline
  const cabinGeo = extrudeProfile(
    [
      [-0.9, 0.92],
      [-0.7, 1.3, -0.2, 1.34],
      [0.32, 1.32, 0.6, 0.94],
      [-0.9, 0.92],
    ],
    GREENHOUSE_DEPTH,
    0.04
  );
  body.add(new THREE.Mesh(cabinGeo, glass));

  // Headlight and taillight strips. Their brightness follows the ignition.
  const dimHead = new THREE.Color(0x55564a);
  const brightHead = new THREE.Color(0xffffee);
  const headMat = new THREE.MeshBasicMaterial({ color: dimHead.clone() });
  const dimTail = new THREE.Color(0x6a1712);
  const brightTail = new THREE.Color(0xff4a3d);
  const tailMat = new THREE.MeshBasicMaterial({ color: dimTail.clone() });
  const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.92), headMat);
  headlight.position.set(1.27, 0.66, 0);
  const taillight = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.92), tailMat);
  taillight.position.set(-1.29, 0.74, 0);
  body.add(headlight, taillight);


  // Wheels: dark tyre, bright rim with a hub, spun by distance travelled
  const tyreGeo = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.26, 32).rotateZ(Math.PI / 2);
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.9 });
  const rimGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.27, 24).rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd6dbe3, metalness: 1, roughness: 0.22 });
  const wheels = [];
  for (const wx of [-0.82, 0.82]) {
    for (const wz of [-0.58, 0.58]) {
      const wheel = new THREE.Group();
      wheel.add(new THREE.Mesh(tyreGeo, tyreMat), new THREE.Mesh(rimGeo, rimMat));
      wheel.position.set(wx, WHEEL_RADIUS, wz);
      car.add(wheel);
      wheels.push(wheel);
    }
  }
  group.add(car);

  // Driver who walks over and gets in
  const driver = buildFigure(0x2f80ed);
  group.add(driver);

  // Destination flag. Children are relative to the flag's base so it can grow in place.
  const flag = new THREE.Group();
  flag.position.set(FLAG_X, GROUND_Y, 0);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 2.4, 12),
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.8, roughness: 0.3 })
  );
  pole.position.y = 1.2;
  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 0.6),
    new THREE.MeshStandardMaterial({ color: 0x2f80ed, side: THREE.DoubleSide, roughness: 0.6 })
  );
  cloth.position.set(0.5, 2.1, 0);
  flag.add(pole, cloth);
  group.add(flag);

  // p: scroll progress. time: seconds. onStage: whether the story is on screen.
  function update(p, time, onStage) {
    group.visible = onStage && p > 0.42;
    if (!group.visible) return;

    // Car fades in with a small grow
    const appear = easeOut(seg(p, 0.44, 0.48));
    car.visible = appear > 0;
    car.scale.setScalar(Math.max(appear, 0.001));

    // Driver walks over, then gets in (shrinks out of view)
    const walk = seg(p, 0.44, 0.54);
    driver.visible = p >= 0.44 && p < 0.555;
    const bob = walk > 0 && walk < 1 ? Math.abs(Math.sin(time * 9)) * 0.05 : 0;
    driver.position.set(lerp(-8.0, START_X - 0.6, easeInOut(walk)), GROUND_Y + bob, 0);

    // Engine starts: headlights and taillights come on
    const ignition = seg(p, 0.55, 0.6);
    headMat.color.copy(dimHead).lerp(brightHead, ignition);
    tailMat.color.copy(dimTail).lerp(brightTail, ignition);
    body.position.y = ignition > 0 ? Math.sin(time * 55) * 0.01 * ignition : 0;

    // Glide sideways to the new location
    const drive = easeInOut(seg(p, 0.62, 0.95));
    const carX = lerp(START_X, END_X, drive);
    car.position.x = carX;
    const distance = carX - START_X;
    for (const wheel of wheels) wheel.children.forEach((part) => (part.rotation.x = -distance / WHEEL_RADIUS));
    for (let i = 0; i < DASH_COUNT; i++) {
      dashes[i].position.x = ((((i * 2 - distance) % PERIOD) + PERIOD) % PERIOD) - PERIOD / 2;
    }

    // Flag rises at the new location
    const flagIn = easeOut(seg(p, 0.9, 0.97));
    flag.visible = flagIn > 0;
    flag.scale.setScalar(Math.max(flagIn, 0.001));
    cloth.rotation.y = Math.sin(time * 2.4) * 0.18;
  }

  return { group, update };
}
