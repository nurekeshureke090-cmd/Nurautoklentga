/**
 * alesia-threejs.ts
 *
 * Sof matematik C++ renderer (alesia.cpp) ning Three.js/WebGL versiyasi.
 * Bir xil kamera pozitsiyalari, bir xil devorlar, odamlar va terrain —
 * lekin PBR material + HDR lighting bilan fotorealistik ko'rinish.
 *
 * Foydalanish:
 *   import { BattleScene } from './alesia-threejs';
 *   const scene = new BattleScene(canvasElement);
 *   scene.goToFrame(120); // 5-soniya (24fps)
 *   scene.dispose();
 */

import * as THREE from 'three';

// ─── Ranglar (C++ col() funksiyasidan) ──────────────────────────────────────
function hex(c: number): THREE.Color {
  return new THREE.Color(
    ((c >> 16) & 0xff) / 255,
    ((c >> 8) & 0xff) / 255,
    (c & 0xff) / 255,
  );
}

// ─── C++ unitNoise() ekvivalenti ─────────────────────────────────────────────
function unitNoise(n: number): number {
  n = ((n ^ 61) ^ (n >> 16)) >>> 0;
  n = (n * 9) >>> 0;
  n = (n ^ (n >> 4)) >>> 0;
  n = (n * 0x27d4eb2d) >>> 0;
  n = (n ^ (n >> 15)) >>> 0;
  return (n & 65535) / 65535;
}

// ─── Ground height (C++ ground() funksiyasi) ─────────────────────────────────
function ground(x: number, z: number): number {
  const r = Math.sqrt(x * x + z * z);
  const sat = (v: number) => Math.max(0, Math.min(1, v));
  return (
    11 * sat((30 - r) * 0.105) +
    0.33 * Math.sin(0.19 * x) * Math.cos(0.15 * z) +
    sat((r - 55) / 55) * (8 + 6 * Math.sin(0.09 * x + 0.03 * z) + 5 * Math.cos(0.087 * z)) +
    Math.max(0, r - 122) * (0.16 + 0.068 * Math.cos(x * 0.08 + z * 0.059))
  );
}

// ─── Material cache ───────────────────────────────────────────────────────────
const matCache = new Map<number, THREE.MeshStandardMaterial>();

function mat(colorHex: number, roughness = 0.85, metalness = 0.1): THREE.MeshStandardMaterial {
  const key = colorHex * 1000 + Math.round(roughness * 10) + Math.round(metalness * 100);
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({
      color: hex(colorHex),
      roughness,
      metalness,
    }));
  }
  return matCache.get(key)!;
}

// ─── Mesh factory'lar ─────────────────────────────────────────────────────────

/**
 * C++ cube() → THREE.BoxGeometry
 * o = markaz, ax/ay/az = yarim o'lchamlar, k = rang hex
 */
function addBox(
  parent: THREE.Object3D,
  ox: number, oy: number, oz: number,
  ax: number, ay: number, az: number,
  colorHex: number,
  roughness = 0.85,
  metalness = 0.1,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(ax * 2, ay * 2, az * 2);
  const mesh = new THREE.Mesh(geo, mat(colorHex, roughness, metalness));
  mesh.position.set(ox, oy, oz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * C++ rod() → THREE.CylinderGeometry (yupqa silindr)
 * a→b orasida rod
 */
function addRod(
  parent: THREE.Object3D,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  w: number,
  colorHex: number,
): THREE.Mesh {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const geo = new THREE.CylinderGeometry(w, w, len, 6);
  const mesh = new THREE.Mesh(geo, mat(colorHex, 0.9, 0));
  const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2;
  mesh.position.set(mx, my, mz);
  // Direction
  const dir = new THREE.Vector3(dx, dy, dz).normalize();
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

// ─── BattleScene sinfi ────────────────────────────────────────────────────────

export class BattleScene {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private root: THREE.Group;
  private animFrame = 0;
  private rafId = 0;

  constructor(canvas: HTMLCanvasElement) {
    // Renderer
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(canvas.clientWidth, canvas.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf1d7ad);
    this.scene.fog = new THREE.FogExp2(0xf1d7ad, 0.008);

    // Camera
    this.camera = new THREE.PerspectiveCamera(55, canvas.clientWidth / canvas.clientHeight, 0.5, 400);

    // Lighting
    this._setupLights();

    // Root group
    this.root = new THREE.Group();
    this.scene.add(this.root);

    // Build static scene
    this._buildTerrain();
    this._buildWalls();

    // Initial frame
    this.goToFrame(0);
  }

  private _setupLights(): void {
    // Ambient
    this.scene.add(new THREE.AmbientLight(0xfff8e7, 0.55));

    // Sun (C++: sun = {-0.72, 0.68, 0.42})
    const sun = new THREE.DirectionalLight(0xfff0cc, 2.2);
    sun.position.set(-72, 68, 42);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 300;
    sun.shadow.camera.left = -120;
    sun.shadow.camera.right = 120;
    sun.shadow.camera.top = 120;
    sun.shadow.camera.bottom = -120;
    sun.shadow.bias = -0.001;
    this.scene.add(sun);

    // Fill light
    const fill = new THREE.HemisphereLight(0x8ab0d0, 0x6b5c3e, 0.4);
    this.scene.add(fill);
  }

  private _buildTerrain(): void {
    // Terrain grid (C++ terrain() simplification)
    const size = 200;
    const segs = 80;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, ground(x, z));
    }
    geo.computeVertexNormals();

    // Terrain color (vertex colors based on height)
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const c = y < 2 ? hex(0x92816a) : hex(0x686638);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0,
    });
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = true;
    this.scene.add(terrain);

    // Trees (C++ cone trees)
    for (let i = 0; i < 110; i++) {
      const v0 = Math.sin(i * 2.4) * Math.sqrt(i) * 1.55;
      const v1 = Math.cos(i * 2.4) * Math.sqrt(i) * 1.55;
      const gx = v0, gz = v1;
      const gy = ground(gx, gz);
      const h = 0.7 + unitNoise(i) * 1.6;

      // Trunk
      addBox(this.scene, gx, gy + h * 0.5, gz, 0.95, h * 0.5, 1.2, 0xe3c193, 0.9, 0.05);
      // Roof (C++ 0x994429 = reddish brown tile)
      addBox(this.scene, gx, gy + h + 0.18, gz, 1.13, 0.18, 1.42, 0x994429, 0.8, 0.05);
    }

    // Trees on the outskirts
    for (let i = 0; i < 200; i++) {
      const angle = unitNoise(i * 7) * Math.PI * 2;
      const radius = 70 + unitNoise(i * 13) * 50;
      const gx = Math.sin(angle) * radius;
      const gz = Math.cos(angle) * radius;
      const gy = ground(gx, gz);
      const h = 1.5 + unitNoise(i) * 2.5;

      // Tree trunk
      const trunk = new THREE.CylinderGeometry(0.2, 0.3, h, 6);
      const trunkMesh = new THREE.Mesh(trunk, mat(0x5c3d1e, 0.95, 0));
      trunkMesh.position.set(gx, gy + h / 2, gz);
      trunkMesh.castShadow = true;
      this.scene.add(trunkMesh);

      // Tree crown (cone)
      const crownGeo = new THREE.ConeGeometry(h * 0.6, h * 1.4, 7);
      const crownMesh = new THREE.Mesh(crownGeo, mat(0x334837, 0.9, 0));
      crownMesh.position.set(gx, gy + h + h * 0.5, gz);
      crownMesh.castShadow = true;
      this.scene.add(crownMesh);
    }
  }

  private _buildWalls(): void {
    // Inner wall (radius=38, 108 segments — C++ wall())
    this._addCircularWall(38, 108, 1.0);
    // Outer wall (radius=56, 156 segments)
    this._addCircularWall(56, 156, 1.0);
  }

  private _addCircularWall(radius: number, count: number, progress: number): void {
    const total = Math.floor(count * progress);
    for (let i = 0; i < total; i++) {
      const a = (i * Math.PI * 2) / count;
      const fx = Math.sin(a), fz = Math.cos(a);
      const px = fx * radius, pz = fz * radius;
      const py = ground(px, pz);
      const width = (3.18 * radius) / count;

      // Wall block — alternating stone colors
      const stoneColor = i % 2 ? 0x925833 : 0x7e4a2c;
      addBox(this.scene, px, py + 0.97 + 1.45, pz, width, 1.45, 0.25, stoneColor, 0.9, 0.05);

      // Battlements (3 small blocks per segment)
      for (let j = -1; j <= 1; j++) {
        const bx = px - fz * j * width * 0.68;
        const bz = pz + fx * j * width * 0.68;
        const by = py + 1.39 + (1.27 + 0.15 * unitNoise(i + j));
        addBox(this.scene, bx, by, bz, width * 0.28, 1.27 + 0.15 * unitNoise(i + j), 0.31, 0xac7446, 0.88, 0.05);
      }

      // Towers every 12th segment
      if (i % 12 === 0) {
        for (const jj of [-1, 1]) {
          for (const kk of [-1, 1]) {
            const tx = px - fz * 1.17 * jj + fx * 1.17 * kk;
            const tz = pz + fx * 1.17 * jj + fz * 1.17 * kk;
            const ty = ground(tx, tz) + 2.5 + 2.8;
            addBox(this.scene, tx, ty, tz, 0.15, 2.8, 0.15, 0x593420, 0.92, 0.05);
          }
        }
        // Tower rings
        for (const yy of [3.7, 4.6, 5.05]) {
          addBox(this.scene, px, py + yy, pz, 1.6, 0.19, 1.6, 0x965833, 0.85, 0.05);
        }
        // Flag pole
        addRod(this.scene, px, py + 5, pz, px, py + 5 + 3.1, pz, 0.042, 0x493021);
        // Flag (small box)
        addBox(this.scene, px + 0.5, py + 5 + 2.8, pz, 0.5, 0.25, 0.04, 0xd11e19, 0.7, 0);
      }
    }
  }

  private _clearSoldiers(): void {
    const toRemove: THREE.Object3D[] = [];
    this.root.traverse(obj => { if (obj.userData.isSoldier) toRemove.push(obj); });
    for (const obj of toRemove) this.root.remove(obj);
  }

  /**
   * C++ man() → Three.js soldier
   * rome=true: Roman (red + gold), rome=false: Gallic (teal + silver)
   */
  private _addSoldier(px: number, py: number, pz: number, angle: number, id: number, rome: boolean, horse = false): void {
    const group = new THREE.Group();
    group.userData.isSoldier = true;
    group.position.set(px, py, pz);
    group.rotation.y = angle;

    const red = rome ? 0xcd2217 : 0x187080;
    const metal = rome ? 0xe7b361 : 0xb7c4bf;
    const skin = 0xd89360;
    const leather = rome ? 0x575151 : 0x504132;

    const phase = unitNoise(id) * Math.PI * 2;
    const leg = Math.sin(phase) * 0.32;

    if (horse) {
      // Horse body
      addBox(group, 0, 1.12, 0, 0.31, 0.35, 0.84, id % 3 ? 0x673821 : 0xceb696, 0.9, 0.1);
      // Horse head
      addBox(group, 0, 1.6, 0.78, 0.19, 0.22, 0.42, id % 3 ? 0x673821 : 0xceb696, 0.9, 0.1);
      // Horse legs (4)
      for (const jj of [-1, 1]) {
        for (const ll of [-1, 1]) {
          addRod(group, jj * 0.21, 0.97, ll * 0.56, jj * 0.21, 0, ll * 0.56 + leg * jj * ll * 0.5, 0.085, 0x45291e);
        }
      }
    }

    const baseY = horse ? 0.86 : 0;

    // Legs
    for (const jj of [-1, 1]) {
      addRod(group, jj * 0.125, baseY + 1.01, 0, jj * 0.125, baseY + 0.06, horse ? 0.13 : jj * leg * 0.6, 0.086, 0x40291f);
    }

    // Torso/cuirass
    addBox(group, 0, baseY + 1.14 - 0.23, 0, 0.26, 0.16, 0.19, red, 0.7, 0.15);  // lower
    addBox(group, 0, baseY + 1.14 + 0.14, 0, 0.245, 0.26, 0.16, leather, 0.8, 0.05); // chest
    // Breastplate
    addBox(group, 0, baseY + 1.14 + 0.65, 0, 0.189, 0.117, 0.186, metal, 0.4, 0.6);
    // Helmet plume (rome only)
    if (rome) addBox(group, 0, baseY + 1.14 + 0.81 + 0.09, 0, 0.045, 0.09, 0.21, red, 0.7, 0);

    // Shield
    addBox(group, 0.18, baseY + 1.14 + 0.14, 0.30, 0.33, 0.51, 0.056, red, 0.75, 0.05);
    // Shield boss
    addBox(group, 0.18, baseY + 1.14 + 0.14, 0.369, 0.081, 0.086, 0.036, metal, 0.35, 0.65);

    // Spear/sword
    addRod(group, -0.33, baseY + 0.42, 0, -0.33, baseY + 2.72, 0.28, 0.023, 0x3d2918);

    // Skin (head/face area)
    addBox(group, 0, baseY + 1.14 + 0.47, 0, 0.156, 0.17, 0.15, skin, 0.85, 0.02);

    this.root.add(group);
  }

  private _buildArmy(s: number, u: number): void {
    this._clearSoldiers();

    // Roman formation (480 soldiers)
    for (let i = 0; i < 480; i++) {
      const j = i % 48, l = Math.floor(i / 48);
      const a = (j - 24) * 0.023 + (s === 7 ? u * 0.3 : 0);
      const r = 42 + l * 0.99 + (s === 7 ? u * 3 : 0);
      const px = Math.sin(a) * r, pz = Math.cos(a) * r;
      const py = ground(px, pz);
      this._addSoldier(px, py, pz, a, i, true, false);
    }

    // Gallic forces
    if (s === 0 || (s >= 4 && s <= 10)) {
      for (let i = 0; i < 840; i++) {
        const a = (i % 60 - 30) * 0.015 + 0.004 * unitNoise(i);
        let r = 58 + Math.floor(i / 60) * 1.25 + unitNoise(i);
        if (s === 4) r += 16 - 14 * u;
        if (s === 0 || s === 6) r += 6 * (1 - u);
        if (s === 10) r += u * (9 + unitNoise(i) * 8);
        const px = Math.sin(a) * r, pz = Math.cos(a) * r;
        const py = ground(px, pz);
        this._addSoldier(px, py, pz, a + Math.PI, i + 500, false, false);
      }
    }

    // Roman cavalry
    if (s === 8 || s === 9 || s === 10) {
      for (let i = 0; i < 108; i++) {
        const a = (s === 8 ? -1.1 : -0.48) + u * 0.63 - Math.floor(i / 6) * 0.037 + (s === 10 ? 0.6 : 0);
        const r = 79 + (i % 6) * 1.64 - (s === 9 ? 4 * u : 0);
        const px = Math.sin(a) * r, pz = Math.cos(a) * r;
        const py = ground(px, pz);
        this._addSoldier(px, py, pz, a + 1.61, i + 13, true, true);
      }
    }
  }

  /**
   * C++ camera() funksiyasi — frame'ga qarab kamera pozitsiyasi
   */
  private _setCamera(s: number, u: number): void {
    let ex = 0, ey = 0, ez = 0;
    let fx = 0, fy = 0, fz = 0;

    switch (s) {
      case 0:  ex=-13+18*u; ey=14+7*u; ez=77;    fx=0;  fy=3;  fz=53;  break;
      case 1:  { const r=82-20*u; const a=-0.72+u*0.58; ex=Math.sin(a)*r; ey=32; ez=Math.cos(a)*r; fx=0; fy=8; fz=0; } break;
      case 2:  ex=-12+u*30; ey=88; ez=57-16*u;   fx=0;  fy=0;  fz=0;   break;
      case 3:  ex=18+u*25;  ey=123; ez=35;       fx=0;  fy=0;  fz=0;   break;
      case 4:  ex=-22+u*15; ey=9;  ez=53;        fx=0;  fy=5;  fz=74;  break;
      case 5:  ex=-28+u*20; ey=17; ez=38;        fx=14; fy=2;  fz=52;  break;
      case 6:  ex=-11+u*13; ey=6.8+u; ez=64;    fx=5;  fy=3;  fz=54;  break;
      case 7:  ex=11;  ey=3.5; ez=54;           fx=-10+u*10; fy=1; fz=46; break;
      case 8:  ex=-94+15*u; ey=49; ez=112;      fx=-54+30*u; fy=0; fz=55; break;
      case 9:  ex=-32+46*u; ey=15; ez=96;       fx=-21+41*u; fy=4; fz=73; break;
      case 10: ex=38; ey=36+u*11; ez=96;        fx=-4; fy=2;  fz=58;  break;
      default: { const a=0.26+u*0.44; const r=50+64*u; ex=Math.sin(a)*r; ey=22+31*u; ez=Math.cos(a)*r; fx=0; fy=8; fz=0; }
    }

    this.camera.position.set(ex, ey, ez);
    this.camera.lookAt(fx, fy, fz);
  }

  goToFrame(frame: number): void {
    const s = Math.floor(frame / 120);
    const u = (frame % 120) / 120;
    this._setCamera(s, u);
    this._buildArmy(s, u);
    this.renderer.render(this.scene, this.camera);
  }

  startAnimation(): void {
    let frame = 0;
    const animate = () => {
      this.rafId = requestAnimationFrame(animate);
      frame = (frame + 1) % 1440;
      const s = Math.floor(frame / 120);
      const u = (frame % 120) / 120;
      this._setCamera(s, u);
      if (frame % 3 === 0) this._buildArmy(s, u); // army update every 3 frames
      this.renderer.render(this.scene, this.camera);
    };
    animate();
  }

  stopAnimation(): void {
    cancelAnimationFrame(this.rafId);
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  dispose(): void {
    this.stopAnimation();
    matCache.forEach(m => m.dispose());
    matCache.clear();
    this.renderer.dispose();
  }
}
