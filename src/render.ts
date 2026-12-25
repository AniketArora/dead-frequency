import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CHALLENGE_BY_ID } from "./data/challenges";
import { MAP_BY_ID } from "./data/maps";
import type { GameState } from "./sim/types";
import { lavaHot, terrainY } from "./sim/game";

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(58, 1, 0.1, 240);
  player: THREE.Group;
  enemyPool: THREE.Object3D[] = [];
  bossPool: THREE.Object3D[] = [];
  shamblerMat = new THREE.MeshStandardMaterial({
    color: 0x8aa35c,
    roughness: 0.75,
    emissive: 0x314018,
    emissiveIntensity: 0.45,
  });
  eliteMat = new THREE.MeshStandardMaterial({
    color: 0xc44838,
    roughness: 0.6,
    emissive: 0x5a1810,
    emissiveIntensity: 0.5,
  });
  shotPool: THREE.Mesh[] = [];
  pickupPool: THREE.Mesh[] = [];
  props = new THREE.Group();
  horde = new THREE.Group();
  bolts = new THREE.Group();
  orbs = new THREE.Group();
  lamp: THREE.PointLight;
  hatMesh: THREE.Mesh | null = null;
  skinColor = 0x3f4a30;
  hatColor = 0;
  world = new THREE.Group();
  ground: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null;
  lava: THREE.Mesh | null = null;
  vaultBuilt = false;
  loader = new GLTFLoader();
  models: Record<string, THREE.Object3D> = {};
  ready = false;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.7;
    this.player = new THREE.Group();
    this.scene.add(this.player);
    for (let i = 0; i < 120; i++) {
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.78, 3, 6), this.shamblerMat);
      mesh.visible = false;
      this.enemyPool.push(mesh);
      this.horde.add(mesh);
    }
    for (let i = 0; i < 80; i++) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffe08a }));
      mesh.visible = false;
      this.shotPool.push(mesh);
      this.bolts.add(mesh);
    }
    for (let i = 0; i < 160; i++) {
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), new THREE.MeshBasicMaterial({ color: 0x8fd4ff }));
      mesh.visible = false;
      this.pickupPool.push(mesh);
      this.orbs.add(mesh);
    }
    this.scene.add(this.horde, this.bolts, this.orbs, this.props, this.world);
    this.hemi = new THREE.HemisphereLight(0xc5d2b0, 0x3a2c18, 1.05);
    this.sun = new THREE.DirectionalLight(0xffe2b8, 1.15);
    this.sun.position.set(18, 28, 8);
    this.lamp = new THREE.PointLight(0xffb060, 2.2, 28);
    this.scene.add(this.hemi, this.sun, this.lamp);
    this.resize();
    window.addEventListener("resize", () => this.resize());
    void this.loadModels();
  }

  async loadModels(): Promise<void> {
    const names = ["soldier", "zombie", "boss", "chest", "wall", "tower", "barrel", "crate", "grave", "pumpkin", "mask"];
    for (const name of names) {
      try {
        const gltf = await this.loader.loadAsync(`/models/${name}.glb`);
        this.models[name] = gltf.scene;
      } catch {
        /* procedural fallback stays in place */
      }
    }
    if (this.models.soldier) {
      while (this.player.children.length) this.player.remove(this.player.children[0]);
      this.hatMesh = null;
      const body = this.models.soldier.clone(true);
      body.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = false;
      });
      this.player.add(body);
      this.dress(this.skinColor, this.hatColor);
    }
    if (this.player.children.length === 0) {
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.35, 0.8, 4, 8),
        new THREE.MeshStandardMaterial({ color: 0x3f4a30 }),
      );
      body.position.y = 0.8;
      const helm = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0x23261e }),
      );
      helm.position.y = 1.45;
      this.player.add(body, helm);
    }
    if (this.models.zombie) {
      while (this.horde.children.length) this.horde.remove(this.horde.children[0]);
      this.enemyPool = [];
      this.bossPool = [];
      for (let i = 0; i < 120; i++) {
        const body = this.models.zombie.clone(true);
        body.visible = false;
        this.enemyPool.push(body);
        this.horde.add(body);
      }
      if (this.models.boss) {
        for (let i = 0; i < 8; i++) {
          const body = this.models.boss.clone(true);
          body.visible = false;
          this.bossPool.push(body);
          this.horde.add(body);
        }
      }
    }
    this.ready = true;
  }

  dress(skin: number, hat: number): void {
    this.skinColor = skin;
    this.hatColor = hat;
    if (this.player.children.length === 0) return;
    if (skin !== 0x3f4a30) {
      this.player.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || mesh === this.hatMesh) return;
        const src = mesh.material as THREE.MeshStandardMaterial;
        if (!src || !("color" in src)) return;
        const mat = src.clone();
        mat.color = src.color.clone().lerp(new THREE.Color(skin), 0.45);
        mesh.material = mat;
      });
    }
    if (this.hatMesh) {
      this.player.remove(this.hatMesh);
      this.hatMesh = null;
    }
    if (!hat) return;
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.28, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: hat }),
    );
    mesh.position.y = 1.72;
    this.player.add(mesh);
    this.hatMesh = mesh;
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  buildMap(g: GameState): void {
    const map = MAP_BY_ID[g.map];
    const chal = g.challenge ? CHALLENGE_BY_ID[g.challenge] : null;
    this.scene.background = new THREE.Color(map.sky);
    this.scene.fog = new THREE.Fog(map.fog, chal?.blind ? 8 : g.inVault ? 16 : g.map === "fog" ? 12 : 22, chal?.blind ? 32 : g.inVault ? 56 : g.map === "fog" ? 54 : 88);
    if (g.inVault) {
      this.scene.background = new THREE.Color(0x10141c);
      this.scene.fog = new THREE.Fog(0x1c2430, 16, 56);
      this.hemi.color.setHex(0xb4c4d4);
      this.hemi.groundColor.setHex(0x2c3038);
      this.hemi.intensity = 1.7;
      this.sun.color.setHex(0xd4e0ec);
      this.sun.intensity = 1.35;
      this.lamp.color.setHex(0xffe0a0);
      this.lamp.intensity = 4.4;
    } else if (g.map === "fog") {
      this.hemi.color.setHex(0x9ab0c4);
      this.hemi.groundColor.setHex(0x22241e);
      this.sun.color.setHex(0xc8d4e4);
      this.sun.intensity = 1.15;
      this.lamp.color.setHex(0xd4e0f0);
      this.lamp.intensity = 3.4;
      this.hemi.intensity = 1.4;
    } else if (g.map === "dune") {
      this.hemi.color.setHex(0xa08058);
      this.hemi.groundColor.setHex(0x322818);
      this.sun.color.setHex(0xd4b080);
      this.sun.intensity = 1.2;
      this.lamp.color.setHex(0xffc878);
      this.lamp.intensity = 3.4;
      this.hemi.intensity = 1.4;
    } else {
      this.hemi.color.setHex(0x7a8868);
      this.hemi.groundColor.setHex(0x242018);
      this.sun.color.setHex(0xd4c0a0);
      this.sun.intensity = 1.2;
      this.lamp.color.setHex(0xffc070);
      this.lamp.intensity = 3.6;
      this.hemi.intensity = 1.45;
    }
    while (this.world.children.length) this.world.remove(this.world.children[0]);
    this.vaultBuilt = g.inVault;
    const geo = new THREE.PlaneGeometry(200, 200, 56, 56);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, g.inVault ? 0 : terrainY(g, pos.getX(i), pos.getZ(i)));
    }
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: g.inVault ? 0x1a1c22 : map.ground, roughness: 0.96 }),
    );
    this.ground = ground;
    this.world.add(ground);
    const lavaGeo = new THREE.PlaneGeometry(150, 150, 42, 42);
    lavaGeo.rotateX(-Math.PI / 2);
    const lavaPos = lavaGeo.attributes.position;
    for (let i = 0; i < lavaPos.count; i++) {
      lavaPos.setY(i, g.inVault ? 0.05 : terrainY(g, lavaPos.getX(i), lavaPos.getZ(i)) + 0.05);
    }
    lavaGeo.computeVertexNormals();
    const lava = new THREE.Mesh(
      lavaGeo,
      new THREE.MeshBasicMaterial({ color: 0xc45a12, transparent: true, opacity: 0.72 }),
    );
    lava.visible = false;
    this.lava = lava;
    this.world.add(lava);
    const wallModel = this.models.wall;
    const ring = g.inVault ? 16 : 42;
    const walls = g.inVault ? 16 : 22;
    for (let i = 0; i < walls; i++) {
      const a = (i / walls) * Math.PI * 2;
      const x = Math.cos(a) * ring;
      const z = Math.sin(a) * ring;
      if (wallModel) {
        const wall = wallModel.clone(true);
        wall.position.set(x, g.inVault ? 0 : terrainY(g, x, z), z);
        wall.rotation.y = a;
        this.world.add(wall);
      } else {
        const wall = new THREE.Mesh(
          new THREE.BoxGeometry(6.2, 3.4, 1.1),
          new THREE.MeshStandardMaterial({ color: 0x3a3428 }),
        );
        wall.position.set(x, (g.inVault ? 0 : terrainY(g, x, z)) + 1.7, z);
        wall.rotation.y = a;
        this.world.add(wall);
      }
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.3;
      const x = Math.cos(a) * (g.inVault ? 13 : 18);
      const z = Math.sin(a) * (g.inVault ? 13 : 22);
      const src = i % 3 === 0 ? this.models.barrel : i % 3 === 1 ? this.models.crate : this.models.tower;
      if (!src) continue;
      const p = src.clone(true);
      p.position.set(x, g.inVault ? 0 : terrainY(g, x, z), z);
      this.world.add(p);
    }
  }

  sync(g: GameState): void {
    if (this.vaultBuilt !== g.inVault) this.buildMap(g);
    const lavaOn = lavaHot(g);
    if (this.ground) {
      const map = MAP_BY_ID[g.map];
      this.ground.material.color.setHex(g.inVault ? 0x1a1c22 : map.ground);
    }
    if (this.lava) this.lava.visible = lavaOn;
    this.player.position.set(g.px, g.py, g.pz);
    this.player.rotation.y = g.yaw;
    this.lamp.position.set(g.px, g.py + 3.2, g.pz);
    this.camera.position.set(g.px - Math.sin(g.yaw) * 8.2, g.py + 6.4, g.pz - Math.cos(g.yaw) * 8.2);
    this.camera.lookAt(g.px, g.py + 1.15, g.pz);

    const live = [...g.enemies.filter((e) => e.hp > 0)].sort((a, b) => {
      const da = (a.x - g.px) ** 2 + (a.z - g.pz) ** 2;
      const db = (b.x - g.px) ** 2 + (b.z - g.pz) ** 2;
      return da - db;
    });
    const bosses = this.bossPool.length ? live.filter((e) => e.boss) : [];
    const rest = this.bossPool.length ? live.filter((e) => !e.boss) : live;
    const place = (mesh: THREE.Object3D, e: (typeof live)[number] | undefined) => {
      if (!e) {
        mesh.visible = false;
        return;
      }
      mesh.visible = true;
      if ((mesh as THREE.Mesh).isMesh) {
        (mesh as THREE.Mesh).material = e.elite || e.boss || e.miniboss ? this.eliteMat : this.shamblerMat;
        mesh.position.set(e.x, e.y + 0.75, e.z);
      } else {
        mesh.position.set(e.x, e.y, e.z);
        mesh.rotation.y = Math.atan2(g.px - e.x, g.pz - e.z);
      }
      const s = (e.boss ? 1.55 : e.miniboss ? 1.7 : e.elite ? 1.3 : 1) * (g.challenge ? (CHALLENGE_BY_ID[g.challenge]?.enemySize ?? 1) : 1);
      mesh.scale.setScalar(s);
    };
    this.enemyPool.forEach((mesh, i) => place(mesh, rest[i]));
    this.bossPool.forEach((mesh, i) => place(mesh, bosses[i]));

    this.shotPool.forEach((mesh, i) => {
      const shot = g.shots[i];
      const bolt = shot ? undefined : g.bolts[i - g.shots.length];
      mesh.visible = Boolean(shot ?? bolt);
      if (shot) mesh.position.set(shot.x, shot.y, shot.z);
      else if (bolt) mesh.position.set(bolt.x, terrainY(g, bolt.x, bolt.z) + 1.1, bolt.z);
    });

    this.pickupPool.forEach((mesh, i) => {
      const p = g.pickups[i];
      mesh.visible = Boolean(p);
      if (p) {
        mesh.position.set(p.x, terrainY(g, p.x, p.z) + 0.45, p.z);
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.color.setHex(p.kind === "gold" ? 0xe0c040 : p.kind === "power" ? 0xff6a3a : p.kind === "borgar" ? 0xc45a2a : 0x8fd4ff);
      }
    });

    this.props.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.userData.owned) return;
      mesh.geometry.dispose();
      const mat = mesh.material;
      if (Array.isArray(mat)) mat.forEach((row) => row.dispose());
      else mat.dispose();
    });
    this.props.clear();
    for (const z of g.zones) {
      if (z.kind !== "hazard" && z.kind !== "lift" && z.kind !== "tornado" && z.kind !== "lamp") continue;
      const color = z.kind === "hazard" ? 0x8f1d1d : z.kind === "lamp" ? 0xe8d48a : 0xb8c4d0;
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(z.r * 0.35, z.r, z.kind === "hazard" ? 0.12 : 3.4, 10),
        new THREE.MeshStandardMaterial({
          color,
          emissive: z.kind === "hazard" ? 0x4a1010 : z.kind === "lamp" ? 0x8a7020 : 0x3a4858,
          transparent: true,
          opacity: 0.55,
        }),
      );
      mesh.position.set(z.x, terrainY(g, z.x, z.z) + (z.kind === "hazard" ? 0.08 : 1.7), z.z);
      mesh.userData.owned = true;
      this.props.add(mesh);
    }
    for (const it of g.interact) {
      const color =
        it.kind === "chest"
          ? 0xc4a15a
          : it.kind === "portal"
            ? 0x66ccff
            : it.kind === "pot"
              ? it.pumpkin
                ? 0xc46a22
                : 0x8a5a32
              : it.kind === "charge"
                ? 0x6fbf7a
                : it.kind === "crypt" || it.kind === "cryptkey" || it.kind === "cryptexit"
                  ? 0x6a88aa
                  : it.kind === "oldmask"
                    ? 0xd8d0c0
                    : it.kind === "grave" || it.kind === "coffin"
                      ? 0x6a7068
                      : it.kind === "greed"
                        ? 0xd4b03a
                        : it.kind === "moai"
                          ? 0x7a6cff
                          : it.kind === "curse"
                            ? 0xa02828
                            : it.kind === "magnet"
                              ? 0x3aa0d4
                              : it.kind === "challenge"
                                ? 0xd46a2a
                                : it.kind === "balance"
                                  ? 0xc8c070
                                  : it.kind === "vendor"
                                    ? 0x2f6d9a
                                    : it.kind === "micro"
                                      ? 0xb0b8c0
                                      : it.kind === "goldkey"
                                        ? 0xf2f0c8
                                        : it.kind === "present"
                                          ? 0xe8a0c8
                                          : it.kind === "boom"
                                            ? 0x4060c0
                                            : it.kind === "egg"
                                              ? 0xe8e0c8
                                              : it.kind === "tumble"
                                                ? 0xa88850
                                                : it.kind === "secret"
                                                  ? 0xc070e0
                                                  : 0x886644;
      let mesh: THREE.Object3D;
      if (it.kind === "chest" && this.models.chest) {
        mesh = this.models.chest.clone(true);
      } else if (it.kind === "cryptexit") {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.6, 2.4, 0.35),
          new THREE.MeshStandardMaterial({ color: 0x8aa0b8, emissive: 0x223344 }),
        );
      } else if (it.kind === "portal") {
        mesh = new THREE.Mesh(
          new THREE.TorusGeometry(1.15, 0.12, 8, 18),
          new THREE.MeshStandardMaterial({ color, emissive: 0x224466 }),
        );
      } else if (it.kind === "grave" && this.models.grave) {
        mesh = this.models.grave.clone(true);
      } else if (it.kind === "pot" && it.pumpkin && this.models.pumpkin) {
        mesh = this.models.pumpkin.clone(true);
      } else if (it.kind === "oldmask" && this.models.mask) {
        mesh = this.models.mask.clone(true);
      } else {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.75, 0.75, 0.75),
          new THREE.MeshStandardMaterial({ color: "used" in it && it.used ? 0x3a3428 : color }),
        );
        mesh.userData.owned = true;
      }
      if (it.kind === "cryptexit" || it.kind === "portal") mesh.userData.owned = true;
      mesh.position.set(it.x, terrainY(g, it.x, it.z) + 0.45, it.z);
      this.props.add(mesh);
      if (it.kind === "charge" && !it.used) {
        const zone = new THREE.Mesh(
          new THREE.RingGeometry(3.6, 4, 24),
          new THREE.MeshBasicMaterial({ color: 0x6fbf7a, side: THREE.DoubleSide, transparent: true, opacity: 0.45 }),
        );
        zone.rotation.x = -Math.PI / 2;
        zone.position.set(it.x, terrainY(g, it.x, it.z) + 0.06, it.z);
        zone.userData.owned = true;
        this.props.add(zone);
      }
    }
    this.renderer.render(this.scene, this.camera);
  }
}
