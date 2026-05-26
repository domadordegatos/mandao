import { Injectable } from '@angular/core';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';

/**
 * ThreeSceneService
 *
 * Servicio profesional para cargar y renderizar modelos .glb en Three.js.
 * Gestiona iluminación, animaciones y rotación dinámica.
 *
 * Características:
 *  - Carga asíncrona de .glb via GLTFLoader
 *  - AnimationMixer con loop infinito de animación principal
 *  - Fondo transparente para integración con Leaflet
 *  - Iluminación realista (Ambient + Directional con sombras)
 *  - Control de rotación suave (giroscopio)
 *  - Canvas 96x96px optimizado para marcadores
 */
@Injectable({
  providedIn: 'root',
})
export class ThreeSceneService {
  // Canvas y renderer
  private canvas?: HTMLCanvasElement;
  private renderer?: THREE.WebGLRenderer;
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;

  // Modelo y animación
  private model?: THREE.Group;
  private mixer?: THREE.AnimationMixer;
  private animations: THREE.AnimationClip[] = [];
  private currentAction?: THREE.AnimationAction;
  private clock = new THREE.Clock();

  // Rotación
  private targetRotationX = 0;
  private currentRotationX = 0;
  private targetRotationY = 0;
  private currentRotationY = 0;
  private rotationLerpSpeed = 0.08; // Suavidad de interpolación
  private readonly MODEL_FRONT_OFFSET_RAD = Math.PI / 2; // +90° de compensación frontal

  // Animación continua
  private rafId?: number;
  private isAnimating = false;

  // Loader
  private gltfLoader = new GLTFLoader();

  // Configuración
  private readonly CANVAS_SIZE = 128;
  private readonly CAMERA_FOV = 50;
  private readonly CAMERA_POSITION = { x: 0, y: 1.5, z: 2.8 };

  constructor() {}

  /**
   * Inicializa la escena Three.js con canvas de tamaño fijo.
   * Configura cámara, renderer y iluminación.
   */
  initialize(): void {
    // Crear canvas cuadrado para el marcador 3D
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.CANVAS_SIZE;
    this.canvas.height = this.CANVAS_SIZE;
    this.canvas.style.width = '80px';
    this.canvas.style.height = '80px';
    this.canvas.style.display = 'block';
    this.canvas.style.pointerEvents = 'none';

    // Configurar renderer con fondo transparente
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true, // Transparencia
      antialias: true,
      powerPreference: 'low-power', // Optimización móvil
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0); // RGBA: transparente
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    // Crear escena
    this.scene = new THREE.Scene();

    // Crear cámara
    this.camera = new THREE.PerspectiveCamera(
      this.CAMERA_FOV,
      this.CANVAS_SIZE / this.CANVAS_SIZE, // aspect 1:1
      0.1,
      1000
    );
    this.camera.position.set(
      this.CAMERA_POSITION.x,
      this.CAMERA_POSITION.y,
      this.CAMERA_POSITION.z
    );
    this.camera.lookAt(0, 0.8, 0);

    // Iluminación
    this.setupLighting();

    // Iniciar loop de animación
    this.startAnimationLoop();
  }

  /**
   * Configura iluminación realista.
   */
  private setupLighting(): void {
    if (!this.scene) return;

    // Luz ambiente (alta para que los materiales PBR sean visibles)
    const ambientLight = new THREE.AmbientLight(0xffffff, 2.5);
    this.scene.add(ambientLight);

    // Luz fill desde abajo-frente
    const fillLight = new THREE.DirectionalLight(0xffffff, 1.5);
    fillLight.position.set(-3, 2, 5);
    this.scene.add(fillLight);

    // Luz direccional principal (sol)
    const directionalLight = new THREE.DirectionalLight(0xffffff, 2.0);
    directionalLight.position.set(5, 10, 7.5);
    directionalLight.castShadow = true;

    // Configurar sombras
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.1;
    directionalLight.shadow.camera.far = 50;
    directionalLight.shadow.camera.left = -10;
    directionalLight.shadow.camera.right = 10;
    directionalLight.shadow.camera.top = 10;
    directionalLight.shadow.camera.bottom = -10;
    directionalLight.shadow.bias = -0.0001;

    this.scene.add(directionalLight);
  }

  /**
   * Carga el modelo .glb de forma asíncrona.
   * Configura AnimationMixer y reproduce la animación principal en loop.
   *
   * @param modelPath Ruta al archivo .glb (ej: 'assets/models/milk_delivery.glb')
   */
  async loadModel(modelPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.gltfLoader.load(
        modelPath,
        (gltf) => {
          this.model = gltf.scene;

          // Auto-normalizar escala para que el modelo ocupe mucho mas espacio visible
          const bbox = new THREE.Box3().setFromObject(this.model);
          const bboxSize = bbox.getSize(new THREE.Vector3());
          const maxDim = Math.max(bboxSize.x, bboxSize.y, bboxSize.z);
          const normalizedScale = maxDim > 0 ? 1.4 / maxDim : 1;
          this.model.scale.setScalar(normalizedScale);

          // Centrar: base en y=0, centrado en x y z
          const scaledBox = new THREE.Box3().setFromObject(this.model);
          const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
          this.model.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);

          this.model.castShadow = true;
          this.model.receiveShadow = true;
          // Acercar la camara para que el personaje llene mas el canvas
          if (this.camera) {
            const finalBox = new THREE.Box3().setFromObject(this.model);
            const sphere = finalBox.getBoundingSphere(new THREE.Sphere());
            const fovRad = (this.CAMERA_FOV * Math.PI) / 180;
            const camDist = (sphere.radius / Math.sin(fovRad / 2)) * 1.1;
            const c = sphere.center;
            // Vista cenital: camara alta mirando hacia abajo, ligero angulo adelante
            this.camera.position.set(c.x, c.y + camDist, c.z + camDist * 0.35);
            this.camera.lookAt(c.x, c.y, c.z);
            this.camera.updateProjectionMatrix();
          }

          // Recursivamente configurar sombras y corregir transparencia en todos los meshes
          this.model.traverse((node) => {
            if (node instanceof THREE.Mesh) {
              node.castShadow = true;
              node.receiveShadow = true;
              const materials = Array.isArray(node.material) ? node.material : [node.material];
              for (const mat of materials) {
                if (!mat) continue;
                // Forzar escritura de profundidad para evitar ver a través del modelo
                mat.depthWrite = true;
                // Si el material tiene opacidad completa, desactivar transparencia
                if (mat.opacity >= 0.99) {
                  mat.transparent = false;
                }
                mat.needsUpdate = true;
              }
            }
          });

          this.scene!.add(this.model);

          // Guardar animaciones
          this.animations = gltf.animations;

          // Crear mixer si hay animaciones
          if (this.animations.length > 0) {
            this.mixer = new THREE.AnimationMixer(this.model);

            // Reproducir la primera animación en loop
            const firstClip = this.animations[0];
            this.currentAction = this.mixer.clipAction(firstClip);
            this.currentAction.setLoop(THREE.LoopRepeat, Infinity);
            this.currentAction.play();

            console.log(
              `✓ Modelo cargado con ${this.animations.length} animación(es). Reproduciendo: "${firstClip.name}"`
            );
          } else {
            console.log('✓ Modelo cargado sin animaciones');
          }

          resolve();
        },
        undefined,
        (error) => {
          console.error('Error cargando modelo:', error);
          reject(error);
        }
      );
    });
  }

  /**
   * Actualiza la rotación del modelo (eje Y).
   *
   * @param degrees Heading geográfico en grados (0=Norte, 90=Este, etc.)
   */
  updateRotation(degrees: number): void {
    // +90° compensa el desfase entre el eje frontal del modelo (Three.js) y el norte geográfico
    this.targetRotationY = (degrees * Math.PI) / 180 + this.MODEL_FRONT_OFFSET_RAD;
  }

  /**
   * Activa o desactiva que la cámara siga la dirección del personaje.
   * Se desactiva durante el visor fullscreen para permitir rotación libre.
   */
  setCameraFollow(follow: boolean): void {
    void follow;
  }

  /**
   * Reorienta el modelo para que mire hacia la cámara en el visor fullscreen.
   */
  faceCamera(): void {
    const facingYaw = (27 * Math.PI) / 180;
    this.targetRotationY = facingYaw;
    this.currentRotationY = facingYaw;
    if (this.model) {
      this.model.rotation.y = facingYaw;
    }
  }

  /**
   * Ajusta inclinación vertical (eje X) en grados.
   */
  setTilt(degrees: number): void {
    const rad = (degrees * Math.PI) / 180;
    // Limitar inclinación para evitar volteos extraños.
    this.targetRotationX = Math.max(-1.1, Math.min(1.1, rad));
  }

  /**
   * Rota incrementalmente el modelo en eje Y (útil para arrastre en fullscreen).
   */
  nudgeYaw(deltaDegrees: number): void {
    this.targetRotationY += (deltaDegrees * Math.PI) / 180;
  }

  /**
   * Fija rotación absoluta en eje Y (grados).
   */
  setYawDegrees(degrees: number): void {
    const rad = (degrees * Math.PI) / 180;
    this.targetRotationY = rad;
    this.currentRotationY = rad;
    if (this.model) {
      this.model.rotation.y = rad;
    }
  }

  /**
   * Fija yaw + tilt absolutos de forma inmediata.
   */
  setFixedPose(yawDegrees: number, tiltDegrees: number): void {
    const yawRad = (yawDegrees * Math.PI) / 180;
    const tiltRad = Math.max(-1.1, Math.min(1.1, (tiltDegrees * Math.PI) / 180));

    this.targetRotationY = yawRad;
    this.currentRotationY = yawRad;
    this.targetRotationX = tiltRad;
    this.currentRotationX = tiltRad;

    if (this.model) {
      this.model.rotation.y = yawRad;
      this.model.rotation.x = tiltRad;
    }
  }

  /**
   * Inclina incrementalmente el modelo en eje X.
   */
  nudgeTilt(deltaDegrees: number): void {
    const next = this.targetRotationX + (deltaDegrees * Math.PI) / 180;
    this.targetRotationX = Math.max(-1.1, Math.min(1.1, next));
  }

  /**
   * Devuelve la orientación objetivo actual del modelo en grados.
   */
  getOrientationDegrees(): { yaw: number; tilt: number } {
    return {
      yaw: (this.targetRotationY * 180) / Math.PI,
      tilt: (this.targetRotationX * 180) / Math.PI,
    };
  }

  /**
   * Obtiene el canvas para insertarlo en Leaflet.
   */
  getCanvas(): HTMLCanvasElement | undefined {
    return this.canvas;
  }

  /**
   * Ajusta el tamaño visual del canvas sin recrear el renderer.
   */
  setDisplaySize(size: number): void {
    if (!this.canvas) {
      return;
    }

    const px = `${Math.round(size)}px`;
    this.canvas.style.width = px;
    this.canvas.style.height = px;
  }

  /**
   * Obtiene el modelo para acceso directo (ej: cambiar materiales).
   */
  getModel(): THREE.Group | undefined {
    return this.model;
  }

  /**
   * Obtiene la lista de animaciones disponibles en el modelo.
   */
  getAnimations(): THREE.AnimationClip[] {
    return this.animations;
  }

  /**
   * Cambia la animación que se reproduce.
   *
   * @param clipIndex Índice de la animación en el array
   */
  switchAnimation(clipIndex: number): void {
    if (!this.mixer || clipIndex < 0 || clipIndex >= this.animations.length) {
      return;
    }

    // Detener acción actual
    if (this.currentAction) {
      this.currentAction.stop();
    }

    // Iniciar nueva animación
    const clip = this.animations[clipIndex];
    this.currentAction = this.mixer.clipAction(clip);
    this.currentAction.setLoop(THREE.LoopRepeat, Infinity);
    this.currentAction.play();

    console.log(`✓ Reproduciendo animación: "${clip.name}"`);
  }

  /**
   * Inicia el loop de renderización con requestAnimationFrame.
   */
  private startAnimationLoop(): void {
    if (this.isAnimating) return;
    this.isAnimating = true;

    const tick = () => {
      if (!this.isAnimating) return;

      // Actualizar mixer (animaciones)
      if (this.mixer) {
        const deltaTime = this.clock.getDelta();
        this.mixer.update(deltaTime);
      }

      // Interpolar rotación suave
      this.currentRotationX +=
        (this.targetRotationX - this.currentRotationX) * this.rotationLerpSpeed;
      this.currentRotationY +=
        (this.targetRotationY - this.currentRotationY) * this.rotationLerpSpeed;
      if (this.model) {
        this.model.rotation.x = this.currentRotationX;
        this.model.rotation.y = this.currentRotationY;
      }

      // Renderizar
      if (this.scene && this.camera && this.renderer) {
        this.renderer.render(this.scene, this.camera);
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  /**
   * Detiene la renderización.
   */
  stopAnimation(): void {
    this.isAnimating = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = undefined;
    }
  }

  /**
   * Reanuda la renderización.
   */
  resumeAnimation(): void {
    if (!this.isAnimating) {
      this.startAnimationLoop();
    }
  }

  /**
   * Libera todos los recursos GPU.
   * Llamar en ngOnDestroy del componente.
   */
  dispose(): void {
    this.stopAnimation();

    if (this.mixer) {
      this.mixer.stopAllAction();
      if (this.model) {
        this.mixer.uncacheRoot(this.model);
      }
    }

    if (this.scene) {
      this.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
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
    }

    console.log('✓ Recursos Three.js liberados');
  }
}
