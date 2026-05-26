/**
 * EJEMPLO DE INTEGRACIÓN: ThreeSceneService en Componente Ionic/Angular
 *
 * Este archivo muestra cómo usar ThreeSceneService en tu home.page.ts
 * para mostrar el modelo .glb sobre el mapa de Leaflet.
 */

// ═══════════════════════════════════════════════════════════════════════════
// 1. EN home.page.ts - IMPORTS
// ═══════════════════════════════════════════════════════════════════════════

import { ThreeSceneService } from '../services/three-scene.service';

// ═══════════════════════════════════════════════════════════════════════════
// 2. EN home.page.ts - PROPIEDADES DE CLASE
// ═══════════════════════════════════════════════════════════════════════════

export class HomePage implements OnInit, AfterViewInit, OnDestroy {
  // ... otras propiedades ...

  private threeSceneService?: ThreeSceneService;
  private currentLocationMarker?: L.Marker;
  private deliveryRouteMarker?: L.Marker;

  constructor(
    // ... otros servicios ...
    private threeSceneService: ThreeSceneService
  ) {}

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. EN ngAfterViewInit - INICIALIZAR SERVICIO
  // ═══════════════════════════════════════════════════════════════════════════

  ngAfterViewInit(): void {
    this.inicializarMapa();
    this.cargarUbicacionActual();

    // Inicializar servicio 3D PARA REPARTIDORES
    this.inicializarModelo3D();

    // ... resto del código ...
  }

  /**
   * Carga el modelo 3D de forma asíncrona.
   */
  private async inicializarModelo3D(): Promise<void> {
    const esRepartidor =
      this.modoIngresoSeleccionado === 'repartidor' ||
      this.usuarioActual?.tipo === 'repartidor';

    if (!esRepartidor) {
      return; // Solo para repartidores
    }

    try {
      // Inicializar Three.js
      this.threeSceneService.initialize();
      console.log('✓ Scene inicializada');

      // Cargar modelo .glb
      await this.threeSceneService.loadModel('assets/models/milk_delivery.glb');
      console.log('✓ Modelo cargado');

      // Obtener canvas e insertarlo en el mapa como marcador
      const canvas = this.threeSceneService.getCanvas();
      if (canvas && this.map) {
        // Crear marcador inicial en tu ubicación
        const markerIcon = L.divIcon({
          html: canvas,
          iconSize: [96, 96],
          iconAnchor: [48, 48],
          popupAnchor: [0, -48],
          className: 'three-model-marker',
        });

        this.currentLocationMarker = L.marker([5.5353, -73.3678], {
          icon: markerIcon,
          zIndexOffset: 1000,
        }).addTo(this.map);

        console.log('✓ Modelo insertado en el mapa');
      }
    } catch (error) {
      console.error('Error inicializando modelo 3D:', error);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. ACTUALIZAR ROTACIÓN (Por ejemplo, desde giroscopio)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Ejemplo: Llamar esto cuando obtengas heading del dispositivo/trayecto
   */
  private actualizarRotacionModelo(headingDegrees: number): void {
    if (!this.threeSceneService) return;
    this.threeSceneService.updateRotation(headingDegrees);
  }

  /**
   * Ejemplo: En animarMovimientoEnRuta, actualizar rotación basada en trayecto
   */
  private animarDeliveryEnRuta(puntosRuta: L.LatLng[]): void {
    if (!this.map || !this.threeSceneService) return;

    let startTime = performance.now();
    const duracionSegundos = 15;
    const duracionMs = duracionSegundos * 1000;

    const animar = (ahora: number) => {
      const progreso = (ahora - startTime) / duracionMs;

      if (progreso >= 1) {
        // Animación completada
        return;
      }

      // Interpolar posición en la ruta
      const indice = Math.min(
        Math.floor(progreso * (puntosRuta.length - 1)),
        puntosRuta.length - 2
      );
      const factor = (progreso * (puntosRuta.length - 1)) % 1;

      const p1 = puntosRuta[indice];
      const p2 = puntosRuta[indice + 1];
      const latActual = p1.lat + (p2.lat - p1.lat) * factor;
      const lngActual = p1.lng + (p2.lng - p1.lng) * factor;

      // Calcular ángulo de movimiento
      const dlat = p2.lat - p1.lat;
      const dlng = p2.lng - p1.lng;
      const headingGrados = Math.atan2(dlat, dlng) * (180 / Math.PI);

      // Actualizar rotación del modelo
      this.actualizarRotacionModelo(headingGrados);

      // Actualizar posición del marcador
      if (this.deliveryRouteMarker) {
        this.deliveryRouteMarker.setLatLng([latActual, lngActual]);
      } else if (this.map) {
        const canvas = this.threeSceneService.getCanvas();
        const icon = L.divIcon({
          html: canvas,
          iconSize: [96, 96],
          iconAnchor: [48, 48],
          className: 'three-model-marker',
        });
        this.deliveryRouteMarker = L.marker([latActual, lngActual], {
          icon: icon,
          zIndexOffset: 1000,
        }).addTo(this.map);
      }

      requestAnimationFrame(animar);
    };

    requestAnimationFrame(animar);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. EN ngOnDestroy - LIMPIAR RECURSOS
  // ═══════════════════════════════════════════════════════════════════════════

  ngOnDestroy(): void {
    // Limpiar recursos Three.js
    if (this.threeSceneService) {
      this.threeSceneService.dispose();
    }

    // ... limpiar otros recursos ...
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. OPCIONAL: SELECCIONAR ANIMACIÓN (Si el modelo tiene múltiples)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Si el modelo tiene múltiples animaciones, puedes cambiar entre ellas.
   */
  private listarAnimacionesDisponibles(): void {
    const anims = this.threeSceneService?.getAnimations();
    if (anims) {
      console.log('Animaciones disponibles:');
      anims.forEach((anim, i) => {
        console.log(`  [${i}] ${anim.name} (${anim.duration.toFixed(2)}s)`);
      });
    }
  }

  /**
   * Cambiar a una animación específica.
   */
  private cambiarAnimacion(indice: number): void {
    this.threeSceneService?.switchAnimation(indice);
  }
}
