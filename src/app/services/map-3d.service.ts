import { Injectable } from '@angular/core';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';
import * as L from 'leaflet';

/**
 * Map3dService
 *
 * Servicio angular que maneja la carga de modelos 3D (.glb) con animaciones,
 * su integración sobre un mapa Leaflet con fondo transparente, sincronización
 * de posición, control de rotación y optimización para dispositivos móviles.
 *
 * Características:
 *   - Carga asíncrona de GLB via GLTFLoader
 *   - AnimationMixer para reproducir animaciones en loop
 *   - Canvas Three.js superpuesto transparente sobre Leaflet
 *   - Control de rotación suave (updateRotation)
 *   - Iluminación realista (Ambient + Directional)
 *   - requestAnimationFrame optimizado (pausa si no hay movimiento)
 */
@Injectable({
  providedIn: 'root',
})
export class Map3dService {
  // ── Estado de renderer ───────────────────────────────────────────
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private renderer?: THREE.WebGLRenderer;
  private canvas?: HTMLCanvasElement;
  private canvasSize = { width: 96, height: 96 }; // Tamaño fijo para marcador

  // ── Modelo y animación ───────────────────────────────────────────
  private model?: THREE.Group;
  private mixer?: THREE.AnimationMixer;
  private actions: THREE.AnimationAction[] = [];
  private currentActionIndex = 0;
  private clock = new THREE.Clock();

  // ── Control de rotación ──────────────────────────────────────────
  private targetRotationY = 0;
  private currentRotationY = 0;
  private rotationLerpSpeed = 0.1; // suavidad de rotación

  // ── Optimización móvil ───────────────────────────────────────────
  private rafId?: number;
  private isAnimating = false;
  private lastMoveTime = 0;
  private animationPauseTimeout?: ReturnType<typeof setTimeout>;
  private readonly PAUSE_AFTER_MS = 3000; // pausa si no hay movimiento en 3s

  // ── Loader ──────────────────────────────────────────────────────
  private gltfLoader = new GLTFLoader();

  // ──────────────────────────────────────────────────────────────────
  /**
   * Inicializa el renderer 3D.
   * Crea scene, camera, renderer con fondo transparente.
   * Configura iluminación realista.
   * NO requiere contenedor en el DOM.
   */
  async initialize(): Promise<void> {
    const w = this.canvasSize.width;
    const h = this.canvasSize.height;

    // Renderer con fondo transparente (alpha: true)
    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'low-power', // optimización móvil
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1));
    this.renderer.setSize(w, h);
    this.renderer.setClearColor(0x000000, 0); // RGBA: negro + alpha=0 (transparente)
    this.renderer.shadowMap.enabled = true;

    this.canvas = this.renderer.domElement;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = null; // sin fondo, para que Leaflet se vea

    // Camera (iso + arriba, mirando al modelo)
    this.camera = new THREE.PerspectiveCamera(
      50,
      w / h,
      0.1,
      1000
    );
    this.camera.position.set(0, 3, 2.5);
    this.camera.lookAt(0, 1, 0);

    // Iluminación
    this.setupLighting();

    // Iniciar animación
    this.startAnimation();
  }

  // ──────────────────────────────────────────────────────────────────
  /**
   * Configura iluminación realista para que el modelo luzca bien.
   */
  private setupLighting(): void {
    if (!this.scene) return;

    // Luz ambiente
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
    this.scene.add(ambientLight);

    // Luz direccional (sol)
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.2);
    directionalLight.position.set(3, 4, 2);
    directionalLight.castShadow = true;

    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.1;
    directionalLight.shadow.camera.far = 20;
    directionalLight.shadow.camera.left = -5;
    directionalLight.shadow.camera.right = 5;
    directionalLight.shadow.camera.top = 5;
    directionalLight.shadow.camera.bottom = -5;

    this.scene.add(directionalLight);
  }

  // ──────────────────────────────────────────────────────────────────
  /**
   * Carga el modelo GLB de forma asíncrona.
   * Configura AnimationMixer y reproduce la primera animación en loop.
   *
   * @param modelPath Ruta relativa al asset (ej: 'assets/models/milk_delivery.glb')
   */
  async loadModel(modelPath: string): Promise<void> {
    if (!this.scene) {
      throw new Error(
        'Scene not initialized. Call initialize() first.'
      );
    }

    return new Promise((resolve, reject) => {
      this.gltfLoader.load(
        modelPath,
        (gltf) => {
          this.model = gltf.scene;

          // Escala y posición
          this.model.scale.set(1, 1, 1);
          this.model.position.set(0, 0, 0);
          this.model.castShadow = true;
          this.model.receiveShadow = true;

          // Configurar animaciones si las hay
          if (gltf.animations.length > 0) {
            this.mixer = new THREE.AnimationMixer(this.model);

            gltf.animations.forEach((clip) => {
              const action = this.mixer!.clipAction(clip);
              action.setLoop(THREE.LoopRepeat, Infinity); // loop infinito
              this.actions.push(action);
            });

            // Reproducir la primera animación
            if (this.actions.length > 0) {
              this.actions[0].play();
              this.currentActionIndex = 0;
            }
          }

          this.scene!.add(this.model);
          resolve();
        },
        undefined,
        (error) => {
          console.error('Error loading model:', error);
          reject(error);
        }
      );
    });
  }

  // ──────────────────────────────────────────────────────────────────
  /**
   * Cambia la animación que se está reproduciendo.
   * @param animationIndex Índice de la animación en el array de actions
   */
  switchAnimation(animationIndex: number): void {
    if (!this.mixer || animationIndex < 0 || animationIndex >= this.actions.length) {
      return;
    }

    // Parar animación actual
    this.actions[this.currentActionIndex].stop();

    // Iniciar nueva animación
    this.currentActionIndex = animationIndex;
    this.actions[this.currentActionIndex].reset();
    this.actions[this.currentActionIndex].play();

    // Reanudar animación
    this.resumeAnimation();
  }

  // ──────────────────────────────────────────────────────────────────
  /**
   * Actualiza la rotación del modelo sobre el eje Y (giroscopio).
   * Aplica lerp suave para evitar rotaciones abruptas.
   *
   * @param degrees Ángulo deseado en grados (0=Este, 90=Norte, etc.)
   */
  updateRotation(degrees: number): void {
    if (!this.model) return;

    // Convertir grados a radianes
    this.targetRotationY = (degrees * Math.PI) / 180;

    // Reanudar animación si estaba pausada
    this.resumeAnimation();
  }

  // ──────────────────────────────────────────────────────────────────
  /**
   * Sincroniza la posición del canvas 3D con coordenadas Leaflet.
   * Útil para fijar el modelo a una posición en el mapa.
   *
   * @param latlng Coordenada Leaflet
   * @param map Instancia del mapa Leaflet
   */
  syncPositionWithMap(latlng: L.LatLng, map: L.Map): void {
    if (!this.canvas) return;

    // Obtener pixel del mapa para esta coordenada
    const point = map.latLngToContainerPoint(latlng);

    // Posicionar el canvas (overlay absoluto sobre el mapa)
    const left = point.x - this.canvas.width / 2;
    const top = point.y - this.canvas.height / 2;

    this.canvas.style.position = 'absolute';
    this.canvas.style.left = `${left}px`;
    this.canvas.style.top = `${top}px`;
    this.canvas.style.pointerEvents = 'none'; // no bloquea interacción con mapa
  }

  // ──────────────────────────────────────────────────────────────────
  /**
   * Inicia el loop de renderización con requestAnimationFrame.
   * Se pausa automáticamente si no hay movimiento por PAUSE_AFTER_MS.
   */
  private startAnimation(): void {
    if (this.isAnimating) return;
    this.isAnimating = true;

    const tick = (now?: number) => {
      if (!this.isAnimating) return;

      // Actualizar mixer si existe
      if (this.mixer) {
        const deltaTime = this.clock.getDelta();
        this.mixer.update(deltaTime);
      }

      // Interpolar rotación
      this.currentRotationY += (this.targetRotationY - this.currentRotationY) * this.rotationLerpSpeed;
      if (this.model) {
        this.model.rotation.y = this.currentRotationY;
      }

      // Renderizar
      if (this.scene && this.camera && this.renderer) {
        this.renderer.render(this.scene, this.camera);
      }

      // Continuar loop
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  // ──────────────────────────────────────────────────────────────────
  /**
   * Pausa la renderización (desactiva requestAnimationFrame).
   * Útil para ahorrar batería en móviles.
   */
  pauseAnimation(): void {
    this.isAnimating = false;
    if (this.rafId !== undefined) {
      cancelAnimationFrame(this.rafId);
      this.rafId = undefined;
    }
  }

  // ──────────────────────────────────────────────────────────────────
  /**
   * Reanuda la renderización y resetea el timer de pausa automática.
   */
  private resumeAnimation(): void {
    // Cancelar timeout anterior
    if (this.animationPauseTimeout) {
      clearTimeout(this.animationPauseTimeout);
    }

    // Reanudar si estaba pausado
    if (!this.isAnimating) {
      this.startAnimation();
    }

    // Registrar este movimiento
    this.lastMoveTime = Date.now();

    // Programar pausa automática
    this.animationPauseTimeout = setTimeout(() => {
      if (Date.now() - this.lastMoveTime >= this.PAUSE_AFTER_MS) {
        this.pauseAnimation();
      }
    }, this.PAUSE_AFTER_MS);
  }

  // ──────────────────────────────────────────────────────────────────
  /**
   * Libera recursos GPU y limpia listeners.
   * Llamar en ngOnDestroy.
   */
  dispose(): void {
    this.pauseAnimation();

    if (this.animationPauseTimeout) {
      clearTimeout(this.animationPauseTimeout);
    }

    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer.uncacheRoot(this.model || new THREE.Object3D());
    }

    if (this.scene) {
      this.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
    }

    if (this.renderer) {
      this.renderer.dispose();
      this.canvas?.remove();
    }
  }

  // ──────────────────────────────────────────────────────────────────
  // Getters para acceso desde componentes
  // ──────────────────────────────────────────────────────────────────

  getCanvas(): HTMLCanvasElement | undefined {
    return this.canvas;
  }

  getModel(): THREE.Group | undefined {
    return this.model;
  }

  getAnimationCount(): number {
    return this.actions.length;
  }

  getCurrentAnimationIndex(): number {
    return this.currentActionIndex;
  }
}
