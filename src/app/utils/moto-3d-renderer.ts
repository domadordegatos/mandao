import * as THREE from 'three';

// ══════════════════════════════════════════════════════════════
//  Paleta de materiales PBR (MeshStandardMaterial en todo)
// ══════════════════════════════════════════════════════════════

interface MatPalette {
  body:        THREE.MeshStandardMaterial;
  bodyDark:    THREE.MeshStandardMaterial;
  metal:       THREE.MeshStandardMaterial;
  chrome:      THREE.MeshStandardMaterial;
  tire:        THREE.MeshStandardMaterial;
  box:         THREE.MeshStandardMaterial;
  boxEdge:     THREE.MeshStandardMaterial;
  jacket:      THREE.MeshStandardMaterial;
  pants:       THREE.MeshStandardMaterial;
  helmet:      THREE.MeshStandardMaterial;
  visor:       THREE.MeshStandardMaterial;
  headlight:   THREE.MeshStandardMaterial;
  turnSignal:  THREE.MeshStandardMaterial;
  exhaust:     THREE.MeshStandardMaterial;
  seat:        THREE.MeshStandardMaterial;
  boot:        THREE.MeshStandardMaterial;
  stripe:      THREE.MeshStandardMaterial;
  vent:        THREE.MeshStandardMaterial;
  windscreen:  THREE.MeshStandardMaterial;
  shadow:      THREE.MeshBasicMaterial;
}

function buildPalette(): MatPalette {
  const s = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  return {
    body:       s({ color: 0xe74c3c, metalness: 0.08, roughness: 0.50 }),
    bodyDark:   s({ color: 0xc0392b, metalness: 0.05, roughness: 0.65 }),
    metal:      s({ color: 0x8fa8b8, metalness: 0.78, roughness: 0.24 }),
    chrome:     s({ color: 0xccddee, metalness: 0.95, roughness: 0.08 }),
    tire:       s({ color: 0x181818, metalness: 0.00, roughness: 0.93 }),
    box:        s({ color: 0xff4400, metalness: 0.00, roughness: 0.62 }),
    boxEdge:    s({ color: 0xcc3300, metalness: 0.00, roughness: 0.70 }),
    jacket:     s({ color: 0x1e3a5f, metalness: 0.00, roughness: 0.85 }),
    pants:      s({ color: 0x0f2035, metalness: 0.00, roughness: 0.88 }),
    helmet:     s({ color: 0x1a1a2e, metalness: 0.05, roughness: 0.38 }),
    visor:      s({ color: 0x88ccee, metalness: 0.15, roughness: 0.05, transparent: true, opacity: 0.62 }),
    headlight:  s({ color: 0xfffde7, emissive: new THREE.Color(0xfffaaa), emissiveIntensity: 0.8,  metalness: 0.10, roughness: 0.10 }),
    turnSignal: s({ color: 0xffaa00, emissive: new THREE.Color(0xff8800), emissiveIntensity: 0.35, metalness: 0.00, roughness: 0.50 }),
    exhaust:    s({ color: 0x9aabb8, metalness: 0.85, roughness: 0.30 }),
    seat:       s({ color: 0x1a1a1a, metalness: 0.00, roughness: 0.95 }),
    boot:       s({ color: 0x111111, metalness: 0.05, roughness: 0.80 }),
    stripe:     s({ color: 0xffffff, metalness: 0.00, roughness: 0.55 }),
    vent:       s({ color: 0x2a2a2a, metalness: 0.00, roughness: 0.92 }),
    windscreen: s({ color: 0xaaddff, metalness: 0.10, roughness: 0.05, transparent: true, opacity: 0.42 }),
    shadow:     new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.12, depthWrite: false }),
  };
}

// ══════════════════════════════════════════════════════════════
//  MotoDeliveryModel
//
//  Construye un THREE.Group puramente procedural que contiene:
//    – Scooter: chasis, carenado, parabrisas, faro + intermitentes, escape
//    – Dos ruedas instanciadas: neumático + llanta + aro cromado + radios
//    – Cajón de reparto naranja #FF4400 con tapa, franja y cantoneras
//    – Repartidor sentado: piernas, torso, brazos sobre el manillar,
//      cuello, casco full-face con visera, ventilaciones y franja
//
//  Eje de coordenadas
//    Frente = −Z  |  Arriba = +Y  |  Derecha = +X
//
//  Método principal: getModel(): THREE.Group
// ══════════════════════════════════════════════════════════════
export class MotoDeliveryModel {
  private readonly mat: MatPalette = buildPalette();

  // ── Geometrías compartidas entre las dos ruedas (instancing) ──────
  private readonly tireGeom    = new THREE.TorusGeometry(0.42, 0.095, 8, 22);
  private readonly rimDiscGeom = new THREE.CylinderGeometry(0.30, 0.30, 0.11, 14);
  private readonly rimRingGeom = new THREE.TorusGeometry(0.30, 0.028, 6, 14);
  private readonly hubGeom     = new THREE.CylinderGeometry(0.058, 0.058, 0.20, 8);
  private readonly spokeGeom   = new THREE.BoxGeometry(0.020, 0.52, 0.028);

  // ──────────────────────────────────────────────────────────────────
  getModel(): THREE.Group {
    const g = new THREE.Group();
    this.addShadow(g);
    this.addScooterChassis(g);
    this.addWheels(g);
    this.addFrontForks(g);
    this.addHandlebars(g);
    this.addFairingAndLights(g);
    this.addExhaust(g);
    this.addDeliveryBox(g);
    this.addRider(g);
    // Deslizar todo hacia abajo para que los neumáticos rocen y = 0
    g.position.y = -0.02;
    return g;
  }

  // ── Sombra proyectada en el suelo ──────────────────────────────────
  private addShadow(g: THREE.Group): void {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1.10, 28), this.mat.shadow);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.009;
    g.add(m);
  }

  // ── Chasis y paneles de carrocería ────────────────────────────────
  private addScooterChassis(g: THREE.Group): void {
    const { body, bodyDark, metal, seat } = this.mat;

    const add = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number, y: number, z: number,
      rx = 0, ry = 0, rz = 0,
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      g.add(m);
    };

    // Cuerpo principal: bajo asiento / carcasa del motor
    add(new THREE.BoxGeometry(0.52, 0.40, 1.24),         body,     0, 0.75,  0.08);
    // Morro delantero (cilindro cónico horizontal)
    add(new THREE.CylinderGeometry(0.15, 0.28, 0.46, 10), body,    0, 0.76, -0.80, Math.PI / 2);
    // Bloque inferior delantero (conecta morro con cuerpo)
    add(new THREE.BoxGeometry(0.46, 0.22, 0.28),          body,    0, 0.60, -0.72);
    // Estribo / plataforma paso-a-través
    add(new THREE.BoxGeometry(0.60, 0.07, 0.56),          bodyDark, 0, 0.54,  0.06);
    // Parrilla trasera / portaequipajes
    add(new THREE.BoxGeometry(0.52, 0.06, 0.48),          metal,    0, 0.92,  0.84);
    // Asiento (PVC negro texturizado)
    add(new THREE.BoxGeometry(0.46, 0.12, 0.72),          seat,     0, 0.90,  0.14);
    // Faldón inferior / belly fairing
    add(new THREE.BoxGeometry(0.44, 0.12, 1.02),          bodyDark, 0, 0.44,  0.04);
    // Paneles laterales
    for (const sx of [-0.27, 0.27]) {
      add(new THREE.BoxGeometry(0.040, 0.28, 1.12), bodyDark, sx, 0.76, 0.08);
    }
    // Guardabarro trasero
    add(new THREE.BoxGeometry(0.44, 0.10, 0.32), bodyDark, 0, 0.60, 1.22);
  }

  // ── Ruedas (geometría instanciada en ambas) ───────────────────────
  private addWheels(g: THREE.Group): void {
    this.buildWheel(g, -0.96); // delantera
    this.buildWheel(g, +1.02); // trasera
  }

  private buildWheel(g: THREE.Group, z: number): void {
    const { metal, chrome, tire } = this.mat;
    const cy = 0.42; // centro vertical

    const addW = (geo: THREE.BufferGeometry, mat: THREE.Material, rx = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = rx;
      m.position.set(0, cy, z);
      g.add(m);
    };

    addW(this.tireGeom,    tire,   Math.PI / 2); // neumático negro
    addW(this.rimDiscGeom, metal,  Math.PI / 2); // disco de llanta
    addW(this.rimRingGeom, chrome, Math.PI / 2); // aro exterior cromado
    addW(this.hubGeom,     chrome, Math.PI / 2); // buje central

    // 4 radios (misma geometría, girados 45° entre sí en el plano XY vertical)
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(this.spokeGeom, metal);
      spoke.position.set(0, cy, z);
      spoke.rotation.z = (i * Math.PI) / 4;
      g.add(spoke);
    }
  }

  // ── Horquillas delanteras y ejes ─────────────────────────────────
  private addFrontForks(g: THREE.Group): void {
    const { metal, chrome } = this.mat;
    const forkGeom = new THREE.CylinderGeometry(0.036, 0.030, 0.58, 8);
    const axleGeom = new THREE.CylinderGeometry(0.026, 0.026, 0.52, 6);

    for (const sx of [-0.17, 0.17]) {
      const fork = new THREE.Mesh(forkGeom, metal);
      fork.rotation.x = 0.16; // ligera inclinación hacia adelante
      fork.position.set(sx, 0.64, -0.80);
      g.add(fork);
    }

    // Abrazadera triple (triple clamp)
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.07, 0.12), metal);
    clamp.position.set(0, 0.90, -0.76);
    g.add(clamp);

    // Eje delantero
    const fAxle = new THREE.Mesh(axleGeom, chrome);
    fAxle.rotation.z = Math.PI / 2;
    fAxle.position.set(0, 0.42, -0.96);
    g.add(fAxle);

    // Eje trasero
    const rAxle = new THREE.Mesh(axleGeom, chrome);
    rAxle.rotation.z = Math.PI / 2;
    rAxle.position.set(0, 0.42, 1.02);
    g.add(rAxle);
  }

  // ── Manillar, puños y retrovisores ───────────────────────────────
  private addHandlebars(g: THREE.Group): void {
    const { chrome, metal } = this.mat;

    // Vástago de dirección
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.30, 8), metal);
    stem.position.set(0, 1.00, -0.72);
    g.add(stem);

    // Travesaño del manillar
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.76, 8), chrome);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 1.15, -0.72);
    g.add(bar);

    // Mayor diámetro en los extremos = puños de goma
    const gripGeom  = new THREE.CylinderGeometry(0.036, 0.036, 0.11, 8);
    const mArmGeom  = new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6);
    const mHeadGeom = new THREE.BoxGeometry(0.09, 0.06, 0.023);
    const mirrorMat = new THREE.MeshStandardMaterial({ color: 0x334455, metalness: 0.40, roughness: 0.30 });

    for (const sx of [-0.36, 0.36]) {
      const grip = new THREE.Mesh(gripGeom, metal);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(sx, 1.15, -0.72);
      g.add(grip);

      // Brazo del retrovisor
      const mArm = new THREE.Mesh(mArmGeom, metal);
      mArm.position.set(sx, 1.23, -0.72);
      g.add(mArm);

      // Espejo
      const mHead = new THREE.Mesh(mHeadGeom, mirrorMat);
      mHead.position.set(sx * 1.02, 1.28, -0.74);
      g.add(mHead);
    }
  }

  // ── Carenado, parabrisas y luces ─────────────────────────────────
  private addFairingAndLights(g: THREE.Group): void {
    const { body, headlight, turnSignal, windscreen: ws } = this.mat;

    // Parabrisas (semitransparente)
    const wind = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.060), ws);
    wind.position.set(0, 1.08, -0.98);
    g.add(wind);

    // Carcasa del faro
    const hlHouse = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.17, 0.060), body);
    hlHouse.position.set(0, 0.89, -1.06);
    g.add(hlHouse);

    // Lente del faro (emissive activo)
    const hlLens = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.040), headlight);
    hlLens.position.set(0, 0.89, -1.10);
    g.add(hlLens);

    // Intermitentes (luz de tungsteno ámbar)
    const sigGeom = new THREE.BoxGeometry(0.065, 0.055, 0.035);
    for (const sx of [-0.22, 0.22]) {
      const sig = new THREE.Mesh(sigGeom, turnSignal);
      sig.position.set(sx, 0.85, -1.07);
      g.add(sig);
    }
  }

  // ── Tubo de escape + silenciador ─────────────────────────────────
  private addExhaust(g: THREE.Group): void {
    const { exhaust } = this.mat;

    const pipe    = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.84, 8), exhaust);
    pipe.rotation.x = Math.PI / 2 - 0.22;
    pipe.position.set(0.24, 0.37, 0.50);
    g.add(pipe);

    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.040, 0.22, 8), exhaust);
    muffler.rotation.x = Math.PI / 2 - 0.22;
    muffler.position.set(0.24, 0.34, 0.95);
    g.add(muffler);
  }

  // ── Cajón de reparto naranja (estilo Rappi) ───────────────────────
  private addDeliveryBox(g: THREE.Group): void {
    const { box, boxEdge, chrome, stripe } = this.mat;
    const bx = 0.62, by = 0.60, bz = 0.56;
    const bY  = 1.26, bZ  = 0.88;

    // Cuerpo principal
    const mainBox = new THREE.Mesh(new THREE.BoxGeometry(bx, by, bz), box);
    mainBox.position.set(0, bY, bZ);
    g.add(mainBox);

    // Tapa superior (borde oscuro)
    const lid = new THREE.Mesh(new THREE.BoxGeometry(bx + 0.01, 0.045, bz + 0.01), boxEdge);
    lid.position.set(0, bY + by / 2 - 0.005, bZ);
    g.add(lid);

    // Franja reflectante blanca en la cara delantera
    const stripeM = new THREE.Mesh(new THREE.BoxGeometry(bx + 0.015, 0.08, 0.020), stripe);
    stripeM.position.set(0, bY, bZ - bz / 2 - 0.005);
    g.add(stripeM);

    // Cantoneras en las 4 esquinas verticales
    const cornerGeom = new THREE.BoxGeometry(0.055, by, 0.055);
    for (const sx of [-bx / 2 + 0.025, bx / 2 - 0.025]) {
      for (const sz of [-bz / 2 + 0.025, bz / 2 - 0.025]) {
        const corner = new THREE.Mesh(cornerGeom, boxEdge);
        corner.position.set(sx, bY, bZ + sz);
        g.add(corner);
      }
    }

    // Cinchas de sujeción sobre la parrilla (cromadas)
    const strapGeom = new THREE.BoxGeometry(bx + 0.04, 0.038, 0.055);
    for (const sz of [bZ - bz / 2 + 0.06, bZ + bz / 2 - 0.06]) {
      const strap = new THREE.Mesh(strapGeom, chrome);
      strap.position.set(0, 0.94, sz);
      g.add(strap);
    }
  }

  // ── Repartidor sentado ────────────────────────────────────────────
  private addRider(g: THREE.Group): void {
    const { jacket, pants, helmet, visor, boot, vent, stripe } = this.mat;

    // ── Piernas ──────────────────────────────────────────────────
    const thighGeom = new THREE.CylinderGeometry(0.086, 0.076, 0.40, 7);
    const shinGeom  = new THREE.CylinderGeometry(0.068, 0.058, 0.34, 7);
    const footGeom  = new THREE.BoxGeometry(0.12, 0.08, 0.26);

    for (const sx of [-0.17, 0.17]) {
      // Muslo: casi horizontal apuntando al frente
      const thigh = new THREE.Mesh(thighGeom, pants);
      thigh.rotation.x = -1.42;
      thigh.position.set(sx, 0.74, -0.10);
      g.add(thigh);

      // Espinilla: bajando hacia el estribo
      const shin = new THREE.Mesh(shinGeom, pants);
      shin.rotation.x = 0.16;
      shin.position.set(sx, 0.56, 0.18);
      g.add(shin);

      // Bota de trabajo
      const foot = new THREE.Mesh(footGeom, boot);
      foot.position.set(sx, 0.46, 0.28);
      g.add(foot);
    }

    // ── Torso ─────────────────────────────────────────────────────
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.46, 0.52), jacket);
    torso.rotation.x = -0.20; // ligera inclinación hacia el manillar
    torso.position.set(0, 1.12, 0.04);
    g.add(torso);

    // ── Brazos ────────────────────────────────────────────────────
    const uArmGeom = new THREE.CylinderGeometry(0.068, 0.058, 0.42, 7);
    const lArmGeom = new THREE.CylinderGeometry(0.054, 0.046, 0.38, 7);

    for (const sx of [-0.27, 0.27]) {
      const sign = sx > 0 ? 1 : -1;

      // Brazo superior (desde hombro hacia codo)
      const uArm = new THREE.Mesh(uArmGeom, jacket);
      uArm.rotation.x = -1.22;
      uArm.rotation.z = -sign * 0.18;
      uArm.position.set(sx, 1.16, -0.26);
      g.add(uArm);

      // Antebrazo (desde codo hasta el puño del manillar)
      const lArm = new THREE.Mesh(lArmGeom, jacket);
      lArm.rotation.x = -0.92;
      lArm.rotation.z = -sign * 0.10;
      lArm.position.set(sx, 1.17, -0.55);
      g.add(lArm);
    }

    // ── Cuello ────────────────────────────────────────────────────
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.070, 0.12, 8), jacket);
    neck.position.set(0, 1.38, -0.02);
    g.add(neck);

    // ── Casco full-face ───────────────────────────────────────────
    // Cúpula principal (esfera ligeramente aplastada verticalmente)
    const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), helmet);
    helmetShell.scale.set(1, 0.94, 1);
    helmetShell.position.set(0, 1.59, -0.03);
    g.add(helmetShell);

    // Barbilla / mentón
    const chinGuard = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.13, 0.18), helmet);
    chinGuard.position.set(0, 1.47, -0.18);
    g.add(chinGuard);

    // Visera (MeshStandardMaterial semitransparente)
    const visorM = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.20), visor);
    visorM.position.set(0, 1.57, -0.20);
    g.add(visorM);

    // Ventilaciones superiores del casco (2 ranuras)
    const ventGeom = new THREE.BoxGeometry(0.04, 0.04, 0.10);
    for (const sx of [-0.06, 0.06]) {
      const v = new THREE.Mesh(ventGeom, vent);
      v.position.set(sx, 1.79, -0.05);
      g.add(v);
    }

    // Franja central de carreras en la cúpula
    const helmetStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.32), stripe);
    helmetStripe.position.set(0, 1.79, -0.02);
    g.add(helmetStripe);
  }

  // ── Liberar recursos GPU ──────────────────────────────────────────
  dispose(): void {
    // Geometrías instanciadas compartidas
    this.tireGeom.dispose();
    this.rimDiscGeom.dispose();
    this.rimRingGeom.dispose();
    this.hubGeom.dispose();
    this.spokeGeom.dispose();
    // Paleta de materiales
    (Object.values(this.mat) as THREE.Material[]).forEach((m) => m.dispose());
  }
}

// ══════════════════════════════════════════════════════════════
//  Moto3DRenderer
//
//  Wrapper que integra MotoDeliveryModel en un canvas Leaflet.
//  La API pública es mínima e intencionalmente estable:
//
//    canvas          – HTMLCanvasElement para divIcon({ html: renderer.canvas })
//    renderHeading() – re-renderiza la moto al ángulo dado
//                      (0=Este · 90=Norte · 180=Oeste · 270=Sur)
//    dispose()       – libera GPU en ngOnDestroy
// ══════════════════════════════════════════════════════════════
export class Moto3DRenderer {
  private static readonly CANVAS_SIZE = 96;

  /** Nodo canvas que va directamente como `html` de L.divIcon. */
  readonly canvas: HTMLCanvasElement;

  private readonly scene:     THREE.Scene;
  private readonly camera:    THREE.PerspectiveCamera;
  private readonly renderer:  THREE.WebGLRenderer;
  private readonly motoGroup: THREE.Group;
  private readonly model:     MotoDeliveryModel;

  constructor() {
    const SIZE = Moto3DRenderer.CANVAS_SIZE;

    // ── Renderer WebGL con fondo transparente y antialias ─────────
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(SIZE, SIZE);
    this.renderer.setClearColor(0x000000, 0);
    this.canvas = this.renderer.domElement;

    this.scene = new THREE.Scene();

    // ── Cámara cenital ligeramente sesgada al sur
    //    up = (0, 0, −1) → Norte del mundo queda «arriba» en el canvas.
    //    Al llamar renderHeading(90) la moto apunta al Norte del mapa.
    this.camera = new THREE.PerspectiveCamera(46, 1, 0.1, 100);
    this.camera.position.set(0, 6.0, 2.6);
    this.camera.up.set(0, 0, -1);
    this.camera.lookAt(new THREE.Vector3(0, 0.9, 0));

    this.setupLights();

    this.model     = new MotoDeliveryModel();
    this.motoGroup = this.model.getModel();
    this.scene.add(this.motoGroup);

    this.renderHeading(0);
  }

  // ── Iluminación PBR ───────────────────────────────────────────────
  private setupLights(): void {
    // Ambiente: necesario para que MeshStandardMaterial con roughness alto
    // no aparezca completamente negro en zonas sin luz directa.
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.62));

    // Sol principal (superior-izquierda, luz cálida diurna)
    const sun = new THREE.DirectionalLight(0xfff8f0, 1.20);
    sun.position.set(-2.5, 9, 3.5);
    this.scene.add(sun);

    // Relleno lateral derecho (simulado de cielo / ambiente)
    const fill = new THREE.DirectionalLight(0xd0e8ff, 0.45);
    fill.position.set(4.5, 3, -3);
    this.scene.add(fill);

    // Rebote inferior (aclara subchasis, neumáticos y sombra)
    const bounce = new THREE.DirectionalLight(0xffffff, 0.18);
    bounce.position.set(0, -5, 0);
    this.scene.add(bounce);
  }

  // ── API pública ───────────────────────────────────────────────────

  /**
   * Re-renderiza la moto con el heading indicado.
   * @param headingDeg  0=Este · 90=Norte · 180=Oeste · 270=Sur
   */
  renderHeading(headingDeg: number): void {
    // Frente del modelo en Three.js = −Z.
    // Con rotation.y = 0 el frente apunta al Norte del canvas (up = −Z).
    // Fórmula: rotation.y = π/2 − heading_rad
    const rad = (headingDeg * Math.PI) / 180;
    this.motoGroup.rotation.y = Math.PI / 2 - rad;
    this.renderer.render(this.scene, this.camera);
  }

  /** Libera todos los recursos GPU. Llamar en ngOnDestroy. */
  dispose(): void {
    this.model.dispose();
    this.renderer.dispose();
  }
}
