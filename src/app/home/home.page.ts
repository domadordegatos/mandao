import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import * as L from 'leaflet';
import { Router } from '@angular/router';
import { ThreeSceneService } from '../services/three-scene.service';
import { AlertController } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { Pedido } from '../models/pedido.model';
import { Prueba } from '../models/prueba.model';
import { Usuario } from '../models/usuario.model';
import { AutenticacionService } from '../services/autenticacion.service';
import { BotsService, BotRoute } from '../services/bots.service';
import { PedidosService } from '../services/pedidos.service';
import { PruebasService } from '../services/pruebas.service';

const destinationMarkerSize: [number, number] = [42, 42];

const destinationMarkerIcon = L.icon({
  iconUrl: '/media/position.png',
  iconSize: destinationMarkerSize,
  iconAnchor: [destinationMarkerSize[0] / 2, destinationMarkerSize[1]],
  popupAnchor: [0, -destinationMarkerSize[1] + 8],
});

const experimentalFastTextGeocoding = true;

type NominatimFeature = {
  lat?: string;
  lon?: string;
  display_name?: string;
  class?: string;
  type?: string;
  importance?: number;
  address?: {
    road?: string;
    pedestrian?: string;
    house_number?: string;
    neighbourhood?: string;
    suburb?: string;
    city?: string;
    town?: string;
    village?: string;
    county?: string;
    state?: string;
    country?: string;
  };
};

type NominatimCandidate = {
  feature: NominatimFeature;
  punto: L.LatLng;
  distancia: number;
  puntaje: number;
};

type TipoVia = 'calle' | 'carrera' | 'transversal' | 'diagonal' | 'avenida' | 'autopista';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  standalone: false,
})
export class HomePage implements OnInit, AfterViewInit, OnDestroy {
  private readonly USER_FIXED_YAW_DEG = 27;
  private readonly USER_FIXED_TILT_DEG = -41;
  pedidos: Pedido[] = [];
  hayPedidosHechos = false;
  cantidadPedidosHechos = 0;
  simulando = false;
  menuAbierto = false;
  mostrarInfo = false;
  usuarioActual: Usuario | null = null;
  modoIngresoSeleccionado: 'usuario' | 'repartidor' | null = null;
  direccionOrigen = '';
  calleOrigen = '';
  carreraOrigen = '';
  calleDestino = '';
  carreraDestino = '';
  usarUbicacionActualComoOrigen = true;
  buscandoRuta = false;
  busquedaMensaje = '';
  busquedaError = false;
  busquedaMensajeOcultando = false;
  ciudadActual = '';
  pasoActivo: 'origen' | 'destino' = 'origen';
  permitiendoAjusteDestino = false;
  destinoConfirmado = false;
  destinoDefinitivo: { lat: number; lng: number } | null = null;
  coincidenciasDestino: Array<{ punto: L.LatLng; etiqueta: string; distancia: string }> = [];
  origenConfirmado = false;
  origenDefinitivo: { lat: number; lng: number } | null = null;
  coincidenciasOrigen: Array<{ punto: L.LatLng; etiqueta: string; distancia: string }> = [];
  direccionOrigenInput = '';
  direccionDestinoInput = '';
  detallePedidoInput = '';
  metodoPago: 'efectivo' | 'transferencia' = 'efectivo';
  lugarPago: 'recogida' | 'entrega' | 'anticipado' = 'entrega';
  trazandoRuta = false;
  esperandoDelivery = false;
  mostrarCartelBienvenida = true;
  cartelOcultando = false;
  rutaTrazada = false;
  distanciaRutaKm: number | null = null;
  visor3DAbierto = false;

  @ViewChild('visor3DHost') private visor3DHost?: ElementRef<HTMLDivElement>;

  private map?: L.Map;
  private markersLayer = L.layerGroup();
  private rutaLayer = L.layerGroup();
  private interseccionLayer = L.layerGroup();
  private origenLayer = L.layerGroup();
  private destinoLayer = L.layerGroup();
  private botsLayer = L.layerGroup();
  private puntoOrigenMarker?: L.Marker;
  private puntoDestinoMarker?: L.Marker;
  private permitiendoAjusteOrigen = false;
  private ubicacionActual?: L.LatLng;
  private geocodeCache = new Map<string, L.LatLng | null>();
  private nominatimQueue: Promise<void> = Promise.resolve();
  private siguienteRequestNominatim = 0;
  private readonly debugGeocoding = false;
  private overpassConsultaInvalida = false;
  private avisoOverpassDeshabilitadoMostrado = false;
  private pedidosSub?: Subscription;
  private simulationFrameId?: number;
  private deliveryRouteFrameId?: number;
  private deliveryRouteMarker?: L.Marker;
  private deliveryRouteUses3D = false;
  private deliveryRouteLine?: L.Polyline;
  private ultimoMovimiento?: { deltaLat: number; deltaLng: number };
  private temporizadorCartelId?: number;
  private temporizadorMensajeId?: number;
  private temporizadorMensajeOcultadoId?: number;
  private modeloMarker3D?: L.Marker;
  private threeSceneInitialized = false;
  private readonly deliveryModelPath = 'assets/models/milk_delivery.glb';
  private readonly deliveryThreeSceneService = new ThreeSceneService();
  private deliveryThreeSceneInitialized = false;
  private readonly zoomCargaNormal = 17;
  private clicksTruco3D = 0;
  private temporizadorClicksTruco3DId?: number;
  private giroscopioActivo = false;
  private headingGiroscopioSuavizado?: number;
  private botsActivos = false;
  private botMarkers: L.Marker[] = [];
  private botThreeSceneServices: ThreeSceneService[] = [];
  private botAnimFrameIds: Array<number | undefined> = [];
  sliderYaw = 0;
  sliderTilt = 0;
  private ultimoYawSlider = 0;
  private ultimoTiltSlider = 0;
  private ultimoLogPoseUsuarioMs = 0;
  private readonly intervaloLogPoseUsuarioMs = 800;
  private ultimoZoomRegistrado?: number;

  constructor(
    private readonly autenticacionService: AutenticacionService,
    private readonly router: Router,
    private readonly botsService: BotsService,
    private readonly pedidosService: PedidosService,
    private readonly pruebasService: PruebasService,
    private readonly alertController: AlertController,
    private readonly threeSceneService: ThreeSceneService
  ) {}

  async ngOnInit(): Promise<void> {
    await this.cargarInformacionUsuario();
  }

  ngAfterViewInit(): void {
    this.inicializarMapa();
    this.cargarUbicacionActual();
    void this.inicializarGiroscopioSiDisponible();
    this.temporizadorCartelId = window.setTimeout(() => {
      this.ocultarCartelBienvenidaConAnimacion();
    }, 7000);
    this.pedidosSub = this.pedidosService.obtenerPedidos().subscribe((pedidos) => {
      this.pedidos = pedidos;
      this.actualizarIndicadorPedidosHechos();
      this.pintarPedidosEnMapa();
    });

    void this.inicializarBotsEnMapa();
    this.inicializarModelo3D();
  }

  ngOnDestroy(): void {
    this.cerrarVisor3D(true);
    this.pedidosSub?.unsubscribe();
    this.detenerGiroscopio();
    if (this.temporizadorClicksTruco3DId) {
      window.clearTimeout(this.temporizadorClicksTruco3DId);
      this.temporizadorClicksTruco3DId = undefined;
    }
    if (this.temporizadorCartelId) {
      window.clearTimeout(this.temporizadorCartelId);
      this.temporizadorCartelId = undefined;
    }
    if (this.temporizadorMensajeId) {
      window.clearTimeout(this.temporizadorMensajeId);
      this.temporizadorMensajeId = undefined;
    }
    if (this.temporizadorMensajeOcultadoId) {
      window.clearTimeout(this.temporizadorMensajeOcultadoId);
      this.temporizadorMensajeOcultadoId = undefined;
    }
    if (this.simulationFrameId) {
      cancelAnimationFrame(this.simulationFrameId);
    }
    if (this.deliveryRouteFrameId) {
      cancelAnimationFrame(this.deliveryRouteFrameId);
    }
    this.detenerBots();
    if (this.threeSceneInitialized) {
      this.threeSceneService.dispose();
    }
    if (this.deliveryThreeSceneInitialized) {
      this.deliveryThreeSceneService.dispose();
    }
    this.map?.remove();
  }

  private async inicializarModelo3D(): Promise<void> {
    if (!this.map) return;
    try {
      if (!this.usuarioActual) {
        this.usuarioActual = await this.autenticacionService.obtenerUsuarioActual();
      }

      this.threeSceneService.initialize();
      const rutaModeloUsuario = this.obtenerRutaModeloSegunSexo(this.usuarioActual?.sexo);
      await this.threeSceneService.loadModel(rutaModeloUsuario);
      this.threeSceneInitialized = true;

      this.deliveryThreeSceneService.initialize();
      await this.deliveryThreeSceneService.loadModel(this.deliveryModelPath);
      this.deliveryThreeSceneInitialized = true;

      console.log('✓ Modelo GLB listo');
      if (this.ubicacionActual) {
        this.colocarMarcador3DEnMapa(this.ubicacionActual.lat, this.ubicacionActual.lng, 0);
      }
    } catch (error) {
      console.error('Error inicializando modelo 3D:', error);
    }
  }

  private colocarMarcador3DEnMapa(lat: number, lng: number, heading: number = 0): void {
    if (!this.map) return;
    const size = this.obtenerTamanoPersonajePrincipal3D();
    this.threeSceneService.setDisplaySize(size);
    this.aplicarEstiloPersonajePrincipal3D();
    if (!this.esModoUsuarioParticular()) {
      this.threeSceneService.updateRotation(heading);
    } else {
      this.aplicarPoseFijaUsuario();
    }
    const canvas = this.threeSceneService.getCanvas();
    if (!canvas) return;
    if (this.modeloMarker3D) {
      this.modeloMarker3D.setIcon(this.crearIcono3D(size));
      this.modeloMarker3D.setLatLng([lat, lng]);
      this.aplicarVisibilidadPersonajesPorZoom();
      return;
    }
    const markerIcon = this.crearIcono3D(size);
    this.modeloMarker3D = L.marker([lat, lng], {
      icon: markerIcon,
      zIndexOffset: 1000,
    }).addTo(this.map);
    this.registrarClicksTrucoMarcador3D(this.modeloMarker3D);
    this.aplicarVisibilidadPersonajesPorZoom();
    console.log('✓ Marcador 3D colocado en mapa');
  }

  async centrarMapaEnMiPosicion(): Promise<void> {
    await this.inicializarGiroscopioSiDisponible();

    if (!this.map) {
      return;
    }

    const posicion = this.ubicacionActual ?? (await this.obtenerUbicacionActualComoOrigen());
    if (!posicion) {
      this.actualizarMensajeBusqueda('No se pudo obtener tu ubicacion actual.', true);
      return;
    }

    this.map.setView(posicion, this.zoomCargaNormal, { animate: true });
  }

  private async inicializarGiroscopioSiDisponible(): Promise<void> {
    if (this.giroscopioActivo || !this.esDispositivoMovil() || typeof window === 'undefined') {
      return;
    }

    // El giroscopio solo se usa para repartidores.
    if (!this.esModoRepartidorActivo()) {
      return;
    }

    if (!('DeviceOrientationEvent' in window)) {
      return;
    }

    const maybeWithPermission = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    // iOS requiere permiso explícito y debe ser tras interacción del usuario.
    if (typeof maybeWithPermission.requestPermission === 'function') {
      try {
        const estado = await maybeWithPermission.requestPermission();
        if (estado !== 'granted') {
          return;
        }
      } catch {
        return;
      }
    }

    window.addEventListener('deviceorientation', this.manejarOrientacionDispositivo, true);
    this.giroscopioActivo = true;
  }

  private detenerGiroscopio(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('deviceorientation', this.manejarOrientacionDispositivo, true);
    }
    this.giroscopioActivo = false;
    this.headingGiroscopioSuavizado = undefined;
  }

  private manejarOrientacionDispositivo = (event: DeviceOrientationEvent): void => {
    if (!this.threeSceneInitialized || this.visor3DAbierto || !this.modeloMarker3D) {
      return;
    }

    if (!this.esModoRepartidorActivo()) {
      return;
    }

    // No sobreescribir dirección durante simulación/ruta animada.
    if (this.simulando || this.deliveryRouteUses3D || this.deliveryRouteFrameId) {
      return;
    }

    const heading = this.calcularHeadingDispositivo(event);
    if (heading === null) {
      return;
    }

    const previo = this.headingGiroscopioSuavizado;
    if (previo === undefined) {
      this.headingGiroscopioSuavizado = heading;
    } else {
      const delta = ((heading - previo + 540) % 360) - 180;
      this.headingGiroscopioSuavizado = (previo + delta * 0.22 + 360) % 360;
    }

    this.threeSceneService.updateRotation(this.headingGiroscopioSuavizado);
  };

  private calcularHeadingDispositivo(event: DeviceOrientationEvent): number | null {
    const iosHeading = (event as unknown as { webkitCompassHeading?: number }).webkitCompassHeading;
    if (typeof iosHeading === 'number' && Number.isFinite(iosHeading)) {
      return (iosHeading + 360) % 360;
    }

    if (typeof event.alpha !== 'number' || !Number.isFinite(event.alpha)) {
      return null;
    }

    // En la mayoría de navegadores, alpha aumenta en sentido horario; convertimos a heading geográfico.
    return (360 - event.alpha + 360) % 360;
  }

  private esDispositivoMovil(): boolean {
    const ua = navigator.userAgent || '';
    return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  }

  private esModoRepartidorActivo(): boolean {
    if (this.modoIngresoSeleccionado) {
      return this.modoIngresoSeleccionado === 'repartidor';
    }
    return this.usuarioActual?.tipo === 'repartidor';
  }

  toggleMenu(): void {
    this.menuAbierto = !this.menuAbierto;
  }

  cerrarMenu(): void {
    this.menuAbierto = false;
  }

  async abrirMiInformacion(): Promise<void> {
    await this.cargarInformacionUsuario();
    this.mostrarInfo = true;
    this.menuAbierto = false;
  }

  cerrarPanelInformacion(): void {
    this.mostrarInfo = false;
  }

  async cerrarSesion(): Promise<void> {
    this.menuAbierto = false;
    await this.autenticacionService.logout();
    this.router.navigate(['/login']);
  }

  async cargarUbicacionActual(): Promise<void> {
    if (!navigator.geolocation) {
      console.warn('Geolocalización no disponible en este dispositivo');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
          console.warn('Coordenadas invalidas recibidas desde geolocalizacion:', latitude, longitude);
          return;
        }

        this.ubicacionActual = L.latLng(latitude, longitude);
        this.actualizarContextoUbicacion(this.ubicacionActual).catch((error) => {
          console.warn('No se pudo resolver la ciudad actual:', error);
        });
        this.map?.invalidateSize();
        this.map?.setView([latitude, longitude], 17, { animate: false });
        this.ultimoMovimiento = undefined;
        this.actualizarMarcadorUbicacion(latitude, longitude);
      },
      (error) => {
        console.error('No fue posible obtener la ubicacion actual', error);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async iniciarSimulacion(): Promise<void> {
    if (this.simulando || !this.map) {
      return;
    }

    this.simulando = true;

    try {
      const puntos = await this.pruebasService.obtenerRutaPruebas();
      if (puntos.length === 0) {
        return;
      }

      const bounds = L.latLngBounds(puntos.map((punto) => [punto.lat, punto.lng] as [number, number]));
      this.map.fitBounds(bounds.pad(0.35));

      const [primerPunto, ...resto] = puntos;
      this.ultimoMovimiento = undefined;
      this.actualizarMarcadorUbicacion(primerPunto.lat, primerPunto.lng);

      for (const punto of resto) {
        await this.animarMovimientoHacia(punto, 2000);
      }
    } catch (error) {
      console.error('No fue posible ejecutar la simulacion', error);
    } finally {
      this.simulando = false;
    }
  }

  private inicializarMapa(): void {
    this.map = L.map('mapa-principal', { zoomControl: false }).setView([5.5353, -73.3678], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(this.map);
    this.markersLayer.addTo(this.map);
    this.rutaLayer.addTo(this.map);
    this.interseccionLayer.addTo(this.map);
    this.origenLayer.addTo(this.map);
    this.destinoLayer.addTo(this.map);
    this.botsLayer.addTo(this.map);
    this.map.on('click', (event: L.LeafletMouseEvent) => {
      if (this.pasoActivo === 'origen') {
        this.ajustarOrigenManual(event.latlng);
        return;
      }
      this.ajustarDestinoManual(event.latlng);
    });
    this.map.on('zoom', () => {
      const zoomActual = this.map?.getZoom() ?? this.zoomCargaNormal;
      const sizeActual = this.obtenerTamanoPersonajeActual();
      const tipoCambio = this.ultimoZoomRegistrado === undefined
        ? 'inicio'
        : zoomActual > this.ultimoZoomRegistrado
          ? 'positivo'
          : zoomActual < this.ultimoZoomRegistrado
            ? 'negativo'
            : 'sin-cambio';

      this.ultimoZoomRegistrado = zoomActual;
      console.log('[ZoomMapa]', {
        tipo: tipoCambio,
        zoom: Math.round(zoomActual * 100) / 100,
        tamanoPersonaje: sizeActual,
      });

      this.actualizarTamanoPersonajesPorZoom();
      this.aplicarVisibilidadPersonajesPorZoom();
    });
    // Leaflet necesita conocer el tamaño real del contenedor después de que Ionic termine de renderizar
    setTimeout(() => this.map?.invalidateSize(), 300);
  }

  private async inicializarBotsEnMapa(): Promise<void> {
    if (!this.map || this.botsActivos) {
      return;
    }

    try {
      const rutas = (await this.botsService.obtenerRutasBots())
        .filter((ruta) => ruta.activo && Array.isArray(ruta.puntos) && ruta.puntos.length >= 2)
        .slice(0, 4);

      if (!rutas.length) {
        return;
      }

      this.botsActivos = true;
      this.botMarkers = new Array(rutas.length);
      this.botThreeSceneServices = new Array(rutas.length);
      this.botAnimFrameIds = new Array(rutas.length);

      const tareasBots = rutas.map(async (ruta, botIndex) => {
        const puntoInicial = L.latLng(ruta.puntos[0].lat, ruta.puntos[0].lng);

        const botScene = new ThreeSceneService();
        botScene.initialize();
        await botScene.loadModel(this.deliveryModelPath);
        const size = this.obtenerTamanoPersonajeActual();
        botScene.setDisplaySize(size);
        const canvas = botScene.getCanvas();
        if (!canvas) {
          return;
        }

        const marker = L.marker(puntoInicial, {
          icon: this.crearIcono3DDesdeCanvas(canvas, size),
          zIndexOffset: 850,
        }).addTo(this.botsLayer);

        this.botMarkers[botIndex] = marker;
        this.botThreeSceneServices[botIndex] = botScene;
        this.botAnimFrameIds[botIndex] = undefined;

        const tramos = await this.construirTramosBot(ruta);
        void this.animarBotEnLoop(botIndex, tramos, botScene);
      });

      await Promise.all(tareasBots);

      this.aplicarVisibilidadPersonajesPorZoom();
    } catch (error) {
      console.error('No fue posible inicializar bots en mapa:', error);
      this.botsActivos = false;
    }
  }

  private obtenerRutaModeloSegunSexo(sexo?: 'hombre' | 'mujer'): string {
    if (sexo === 'mujer') {
      return 'assets/models/mujer.glb';
    }
    return 'assets/models/hombre.glb';
  }

  private detenerBots(): void {
    this.botsActivos = false;
    for (const frameId of this.botAnimFrameIds) {
      if (frameId) {
        cancelAnimationFrame(frameId);
      }
    }
    for (const botScene of this.botThreeSceneServices) {
      botScene.dispose();
    }
    this.botAnimFrameIds = [];
    this.botMarkers = [];
    this.botThreeSceneServices = [];
    this.botsLayer.clearLayers();
  }

  private async construirTramosBot(ruta: BotRoute): Promise<L.LatLng[][]> {
    // Para bots priorizamos fluidez: sin depender de red externa (OSRM) para iniciar movimiento.
    return ruta.puntos.map((inicio, i) => {
      const fin = ruta.puntos[(i + 1) % ruta.puntos.length];
      return [
        L.latLng(inicio.lat, inicio.lng),
        L.latLng(fin.lat, fin.lng),
      ];
    });
  }

  private async obtenerRutaCallesEntre(origen: L.LatLng, destino: L.LatLng): Promise<L.LatLng[]> {
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/` +
        `${origen.lng},${origen.lat};${destino.lng},${destino.lat}` +
        `?overview=full&geometries=geojson&steps=false`;

      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`OSRM HTTP ${response.status}`);
      }

      const data: {
        code?: string;
        routes?: Array<{ geometry?: { coordinates?: Array<[number, number]> } }>;
      } = await response.json();

      if (data.code !== 'Ok' || !data.routes?.length) {
        throw new Error('Sin rutas disponibles');
      }

      const coords = (data.routes[0].geometry?.coordinates ?? []).map(
        ([lng, lat]) => L.latLng(lat, lng)
      );

      if (coords.length >= 2) {
        return coords;
      }
    } catch (error) {
      console.warn('Fallo OSRM para tramo de bot, usando segmento directo:', error);
    }

    return [origen, destino];
  }

  private async animarBotEnLoop(
    botIndex: number,
    tramos: L.LatLng[][],
    botScene: ThreeSceneService
  ): Promise<void> {
    if (!tramos.length) {
      return;
    }

    let indiceTramo = 0;
    while (this.botsActivos) {
      const marker = this.botMarkers[botIndex];
      if (!marker) {
        return;
      }

      const tramo = tramos[indiceTramo] ?? [];
      if (tramo.length >= 2) {
        await this.animarMarkerSobreRuta(marker, tramo, 5000, botIndex, botScene);
      }
      indiceTramo = (indiceTramo + 1) % tramos.length;
    }
  }

  private animarMarkerSobreRuta(
    marker: L.Marker,
    ruta: L.LatLng[],
    duracionMs: number,
    botIndex: number,
    botScene: ThreeSceneService
  ): Promise<void> {
    return new Promise((resolve) => {
      if (!this.map || !ruta.length) {
        resolve();
        return;
      }

      const distancias: number[] = [0];
      for (let i = 1; i < ruta.length; i++) {
        distancias.push(distancias[i - 1] + ruta[i - 1].distanceTo(ruta[i]));
      }
      const total = distancias[distancias.length - 1];
      if (total <= 0) {
        marker.setLatLng(ruta[ruta.length - 1]);
        resolve();
        return;
      }

      const inicio = performance.now();
      const tick = (ahora: number) => {
        if (!this.botsActivos) {
          this.botAnimFrameIds[botIndex] = undefined;
          resolve();
          return;
        }

        const progreso = Math.min((ahora - inicio) / duracionMs, 1);
        const objetivo = total * progreso;

        let seg = 1;
        while (seg < distancias.length && distancias[seg] < objetivo) {
          seg++;
        }

        const p1 = ruta[Math.max(seg - 1, 0)];
        const p2 = ruta[Math.min(seg, ruta.length - 1)];
        const d1 = distancias[Math.max(seg - 1, 0)] ?? 0;
        const d2 = distancias[Math.min(seg, distancias.length - 1)] ?? total;
        const tramoDist = Math.max(d2 - d1, 0.000001);
        const factor = (objetivo - d1) / tramoDist;

        const lat = p1.lat + (p2.lat - p1.lat) * factor;
        const lng = p1.lng + (p2.lng - p1.lng) * factor;
        marker.setLatLng([lat, lng]);

        const heading = this.calcularAnguloMovimiento(p1.lat, p1.lng, p2.lat, p2.lng);
        botScene.updateRotation(heading);

        this.aplicarVisibilidadPersonajesPorZoom();

        if (progreso < 1) {
          this.botAnimFrameIds[botIndex] = requestAnimationFrame(tick);
          return;
        }

        this.botAnimFrameIds[botIndex] = undefined;
        resolve();
      };

      this.botAnimFrameIds[botIndex] = requestAnimationFrame(tick);
    });
  }

  toggleOrigenUbicacionActual(): void {
    this.usarUbicacionActualComoOrigen = !this.usarUbicacionActualComoOrigen;
    if (this.usarUbicacionActualComoOrigen) {
      this.direccionOrigen = '';
      this.irAUbicacionActual();
    }
  }

  async usarUbicacionActualComoDestino(): Promise<void> {
    const destino = await this.obtenerUbicacionActualComoOrigen();
    if (!destino || !this.map) {
      this.actualizarMensajeBusqueda('No se pudo usar tu ubicacion actual como destino.', true);
      return;
    }

    this.calleDestino = '';
    this.carreraDestino = '';
    this.direccionDestinoInput = '';
    this.pintarDestinoAproximado(destino);
    this.actualizarMensajeBusqueda('Destino ubicado en tu posicion actual.', false);
  }

  async irAOrigenAproximado(): Promise<void> {
    if (!this.map) {
      return;
    }

    if (this.usarUbicacionActualComoOrigen) {
      await this.irAUbicacionActual();
      return;
    }

    const texto = this.direccionOrigen.trim();
    if (!texto) {
      this.actualizarMensajeBusqueda('Escribe una direccion de origen o usa la brujula.', true);
      return;
    }

    this.buscandoRuta = true;
    this.actualizarMensajeBusqueda('Buscando origen aproximado...', false);

    try {
      const origen = await this.geocodificarDireccion(texto, true);
      if (!origen) {
        this.actualizarMensajeBusqueda('No se encontro una ubicacion aproximada para el origen.', true);
        return;
      }

      this.rutaLayer.clearLayers();
      this.puntoOrigenMarker = L.marker(origen, {
        title: 'Origen',
        icon: destinationMarkerIcon,
      })
        .bindPopup('Origen aproximado')
        .addTo(this.rutaLayer);
      this.map.setView(origen, 16);
      this.actualizarMensajeBusqueda('Origen aproximado localizado en el mapa.', false);
    } catch (error) {
      console.error('Error al buscar origen aproximado:', error);
      this.actualizarMensajeBusqueda('No fue posible buscar el origen en este momento.', true);
    } finally {
      this.buscandoRuta = false;
    }
  }

  async irAUbicacionActual(): Promise<void> {
    const origen = await this.obtenerUbicacionActualComoOrigen();
    if (!origen || !this.map) {
      this.actualizarMensajeBusqueda('No se pudo obtener tu ubicacion actual.', true);
      return;
    }

    this.rutaLayer.clearLayers();
    this.puntoOrigenMarker = L.marker(origen, {
      title: 'Mi ubicacion',
      icon: destinationMarkerIcon,
    })
      .bindPopup('Tu ubicacion actual')
      .addTo(this.rutaLayer);
    this.map.setView(origen, 16);
    this.actualizarMensajeBusqueda('Tu ubicacion actual fue localizada.', false);
  }

  async buscarDestinoAproximado(): Promise<void> {
    if (!this.map || this.buscandoRuta) {
      return;
    }

    this.pasoActivo = 'destino';

    this.buscandoRuta = true;
    this.coincidenciasDestino = [];

    try {
      if (this.usarUbicacionActualComoOrigen) {
        await this.obtenerUbicacionActualComoOrigen();
      }

      if (experimentalFastTextGeocoding) {
        const destinoDirecto = await this.buscarPuntoDirectoExperimental(this.direccionDestinoInput);
        if (destinoDirecto) {
          this.coincidenciasDestino = [];
          this.pintarDestinoAproximado(destinoDirecto);
          this.actualizarMensajeBusqueda('Destino aproximado localizado. Si hace falta, toca el mapa para ajustarlo.', false);
          return;
        }
      }

      const cruceDestino = this.parsearCruce(this.direccionDestinoInput);
      if (!cruceDestino) {
        this.actualizarMensajeBusqueda('No pude interpretar la direccion. Ej: "Cll 13 con Crr 20", "Cll 13 20" o "Transversal 9 con Diagonal 30".', true);
        return;
      }
      this.calleDestino = cruceDestino.calle;
      this.carreraDestino = cruceDestino.carrera;

      const destinoRapido = await this.buscarPuntoRapidoPorCruce();
      if (destinoRapido) {
        this.coincidenciasDestino = [];
        this.pintarDestinoAproximado(destinoRapido);
        this.actualizarMensajeBusqueda('Destino aproximado localizado. Si hace falta, toca el mapa para ajustarlo.', false);
        return;
      }


      const interseccionNominatim = await this.buscarInterseccionNominatimAproximada();
      if (interseccionNominatim) {
        this.coincidenciasDestino = [];
        this.pintarDestinoAproximado(interseccionNominatim);
        this.actualizarMensajeBusqueda('Interseccion aproximada encontrada con Nominatim. Si hace falta, toca el mapa para ajustarla.', false);
        return;
      }

      const consultaDestino = this.construirConsultaDestino();
      const coincidencias = await this.buscarCoincidenciasDestino(consultaDestino);
      if (!coincidencias.length) {
        this.actualizarMensajeBusqueda('No se encontro un destino aproximado en tu zona actual.', true);
        return;
      }

      if (coincidencias.length === 1) {
        this.pintarDestinoAproximado(coincidencias[0].punto);
        this.actualizarMensajeBusqueda('Destino aproximado localizado. Si hace falta, toca el mapa para ajustarlo.', false);
        return;
      }

      this.coincidenciasDestino = coincidencias;
      this.actualizarMensajeBusqueda('Encontre varias coincidencias cercanas. Elige una opcion para ubicar el marcador.', false);
      return;
    } catch (error) {
      console.error('Error al buscar destino aproximado:', error);
      this.actualizarMensajeBusqueda('No fue posible buscar el destino en este momento. Intenta nuevamente.', true);
    } finally {
      this.buscandoRuta = false;
    }
  }

  invertirDestino(): void {
    const calleActual = this.calleDestino;
    this.calleDestino = this.carreraDestino;
    this.carreraDestino = calleActual;
  }

  seleccionarCoincidenciaDestino(indice: number): void {
    const opcion = this.coincidenciasDestino[indice];
    if (!opcion) {
      return;
    }

    this.pintarDestinoAproximado(opcion.punto);
    this.coincidenciasDestino = [];
    this.actualizarMensajeBusqueda(`Destino aproximado seleccionado (${opcion.distancia}). Si hace falta, toca el mapa para ajustarlo.`, false);
  }

  tieneDestinoMarcado(): boolean {
    return !!this.puntoDestinoMarker;
  }

  confirmarDestinoDefinitivo(): void {
    if (!this.puntoDestinoMarker) {
      this.actualizarMensajeBusqueda('Primero ubica un destino aproximado en el mapa.', true);
      return;
    }

    const punto = this.puntoDestinoMarker.getLatLng();
    this.destinoDefinitivo = {
      lat: Number(punto.lat.toFixed(7)),
      lng: Number(punto.lng.toFixed(7)),
    };
    this.destinoConfirmado = true;
    this.permitiendoAjusteDestino = false;
    this.puntoDestinoMarker.dragging?.disable();

    if (!this.origenConfirmado) {
      this.pasoActivo = 'origen';
    }

  }

  habilitarAjusteDestino(): void {
    if (!this.puntoDestinoMarker) {
      return;
    }

    this.destinoConfirmado = false;
    this.destinoDefinitivo = null;
    this.pasoActivo = 'destino';
    this.permitiendoAjusteDestino = true;
    this.puntoDestinoMarker.dragging?.enable();
    this.actualizarMensajeBusqueda('Puedes mover el pin manualmente y luego confirmar el punto definitivo.', false);
  }

  tieneOrigenMarcado(): boolean {
    return !!this.puntoOrigenMarker;
  }

  async buscarOrigenAproximado(): Promise<void> {
    if (!this.map || this.buscandoRuta) {
      return;
    }

    this.pasoActivo = 'origen';

    this.buscandoRuta = true;
    this.coincidenciasOrigen = [];

    try {
      if (!this.ubicacionActual) {
        await this.obtenerUbicacionActualComoOrigen();
      }

      if (experimentalFastTextGeocoding) {
        const origenDirecto = await this.buscarPuntoDirectoExperimental(this.direccionOrigenInput);
        if (origenDirecto) {
          this.coincidenciasOrigen = [];
          this.pintarOrigenAproximado(origenDirecto);
          this.actualizarMensajeBusqueda('Origen localizado. Ajusta si es necesario.', false);
          return;
        }
      }

      const cruceOrigen = this.parsearCruce(this.direccionOrigenInput);
      if (!cruceOrigen) {
        this.actualizarMensajeBusqueda('No pude interpretar la direccion. Ej: "Cll 13 con Crr 20", "Cll 13 20" o "Transversal 9 con Diagonal 30".', true);
        return;
      }
      this.calleOrigen = cruceOrigen.calle;
      this.carreraOrigen = cruceOrigen.carrera;

      const origenRapido = await this.buscarPuntoRapidoPorCruce(this.calleOrigen, this.carreraOrigen);
      if (origenRapido) {
        this.coincidenciasOrigen = [];
        this.pintarOrigenAproximado(origenRapido);
        this.actualizarMensajeBusqueda('Origen localizado. Ajusta si es necesario.', false);
        return;
      }

      const interseccionNominatim = await this.buscarInterseccionNominatimAproximada(this.calleOrigen, this.carreraOrigen);
      if (interseccionNominatim) {
        this.coincidenciasOrigen = [];
        this.pintarOrigenAproximado(interseccionNominatim);
        this.actualizarMensajeBusqueda('Origen aproximado localizado. Ajusta si es necesario.', false);
        return;
      }

      const consultaOrigen = this.construirConsultaDestino(this.calleOrigen, this.carreraOrigen);
      const coincidencias = await this.buscarCoincidenciasDestino(consultaOrigen);
      if (!coincidencias.length) {
        this.actualizarMensajeBusqueda('No se encontro un origen aproximado en tu zona actual.', true);
        return;
      }

      if (coincidencias.length === 1) {
        this.pintarOrigenAproximado(coincidencias[0].punto);
        this.actualizarMensajeBusqueda('Origen localizado. Ajusta si es necesario.', false);
        return;
      }

      this.coincidenciasOrigen = coincidencias;
      this.actualizarMensajeBusqueda('Encontre varias coincidencias para el origen. Elige una opcion.', false);
      return;
    } catch (error) {
      console.error('Error al buscar origen aproximado:', error);
      this.actualizarMensajeBusqueda('No fue posible buscar el origen. Intenta nuevamente.', true);
    } finally {
      this.buscandoRuta = false;
    }
  }

  invertirOrigen(): void {
    const calle = this.calleOrigen;
    this.calleOrigen = this.carreraOrigen;
    this.carreraOrigen = calle;
  }

  seleccionarCoincidenciaOrigen(indice: number): void {
    const opcion = this.coincidenciasOrigen[indice];
    if (!opcion) {
      return;
    }

    this.pintarOrigenAproximado(opcion.punto);
    this.coincidenciasOrigen = [];
    this.actualizarMensajeBusqueda(`Origen seleccionado (${opcion.distancia}). Confirma para fijarlo.`, false);
  }

  confirmarOrigenDefinitivo(): void {
    if (!this.puntoOrigenMarker) {
      this.actualizarMensajeBusqueda('Primero ubica un origen en el mapa.', true);
      return;
    }

    const punto = this.puntoOrigenMarker.getLatLng();
    this.origenDefinitivo = {
      lat: Number(punto.lat.toFixed(7)),
      lng: Number(punto.lng.toFixed(7)),
    };
    this.origenConfirmado = true;
    this.permitiendoAjusteOrigen = false;
    this.puntoOrigenMarker.dragging?.disable();

    if (!this.destinoConfirmado) {
      this.pasoActivo = 'destino';
    }

  }

  habilitarAjusteOrigen(): void {
    if (!this.puntoOrigenMarker) {
      return;
    }

    this.origenConfirmado = false;
    this.origenDefinitivo = null;
    this.pasoActivo = 'origen';
    this.permitiendoAjusteOrigen = true;
    this.puntoOrigenMarker.dragging?.enable();
    this.actualizarMensajeBusqueda('Mueve el pin de origen y confirma de nuevo.', false);
  }

  async irAUbicacionActualComoOrigen(): Promise<void> {
    const origen = await this.obtenerUbicacionActualComoOrigen();
    if (!origen || !this.map) {
      this.actualizarMensajeBusqueda('No se pudo usar tu ubicacion actual como origen.', true);
      return;
    }

    this.calleOrigen = '';
    this.carreraOrigen = '';
    this.direccionOrigenInput = '';
    this.pintarOrigenAproximado(origen);
    this.actualizarMensajeBusqueda('Origen ubicado en tu posicion actual. Confirma si es correcto.', false);
  }

  async solicitarPedido(): Promise<void> {
    if (!this.origenDefinitivo || !this.destinoDefinitivo || !this.map) {
      return;
    }

    const detalleNormalizado = this.detallePedidoInput.trim();
    if (!detalleNormalizado) {
      this.actualizarMensajeBusqueda('Describe brevemente el encargo para que el domiciliario sepa que debe hacer.', true);
      return;
    }

    this.trazandoRuta = true;
    this.esperandoDelivery = true;
    this.rutaTrazada = false;
    this.distanciaRutaKm = null;
    this.actualizarMensajeBusqueda('Pedido solicitado. Estamos a la espera de un delivery disponible...', false);

    try {
      await this.pedidosService.crearPedido({
        clienteUid: this.usuarioActual?.uid,
        cliente: this.obtenerNombreClientePedido(),
        direccion: this.construirResumenDireccionPedido(),
        descripcion: detalleNormalizado,
        detalle: this.construirDetallePedido(detalleNormalizado),
        metodoPago: this.metodoPago,
        lugarPago: this.lugarPago,
        lat: this.destinoDefinitivo.lat,
        lng: this.destinoDefinitivo.lng,
      });

      await this.esperar(2200);
      this.actualizarMensajeBusqueda('Delivery encontrado. Calculando la ruta mas optima...', false);

      let coords: L.LatLng[] = [];
      let distanciaM = 0;
      let fuenteRuta: 'osrm' | 'directa' = 'osrm';

      try {
        const url = `https://router.project-osrm.org/route/v1/driving/` +
          `${this.origenDefinitivo.lng},${this.origenDefinitivo.lat};` +
          `${this.destinoDefinitivo.lng},${this.destinoDefinitivo.lat}` +
          `?overview=full&geometries=geojson&steps=false`;

        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`OSRM HTTP ${response.status}`);
        }

        const data: {
          code?: string;
          routes?: Array<{
            distance?: number;
            geometry?: { coordinates?: Array<[number, number]> };
          }>;
        } = await response.json();

        if (data.code !== 'Ok' || !data.routes?.length) {
          throw new Error('Sin rutas disponibles');
        }

        coords = (data.routes[0].geometry?.coordinates ?? []).map(
          ([lng, lat]) => L.latLng(lat, lng)
        );
        distanciaM = data.routes[0].distance ?? 0;

        if (coords.length < 2) {
          throw new Error('Ruta invalida sin puntos suficientes');
        }
      } catch (osrmError) {
        // Fallback robusto para no bloquear pedidos cuando OSRM no responde.
        fuenteRuta = 'directa';
        coords = [
          L.latLng(this.origenDefinitivo.lat, this.origenDefinitivo.lng),
          L.latLng(this.destinoDefinitivo.lat, this.destinoDefinitivo.lng),
        ];
        distanciaM = coords[0].distanceTo(coords[1]);
        console.warn('OSRM no disponible para pedido, usando ruta directa:', osrmError);
      }

      this.rutaLayer.clearLayers();
      const linea = L.polyline(coords, {
        color: '#2563eb',
        weight: 5,
        opacity: 0.85,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(this.rutaLayer);
      this.deliveryRouteLine = linea;

      this.distanciaRutaKm = Math.round(distanciaM / 100) / 10;
      this.rutaTrazada = true;

      this.map.fitBounds(linea.getBounds().pad(0.15));
      this.iniciarAnimacionDeliveryEnRuta(coords, 15000);
      const detalleRuta = fuenteRuta === 'directa' ? ' (aproximada)' : '';
      this.actualizarMensajeBusqueda(`Ruta trazada${detalleRuta}: ${this.distanciaRutaKm} km`, false);
    } catch (error) {
      console.error('Error al trazar la ruta:', error);
      this.actualizarMensajeBusqueda('No fue posible calcular la ruta en este momento.', true);
    } finally {
      this.esperandoDelivery = false;
      this.trazandoRuta = false;
    }
  }

  limpiarOrigenSeleccionado(): void {
    if (this.trazandoRuta || this.rutaTrazada) {
      return;
    }

    this.origenConfirmado = false;
    this.origenDefinitivo = null;
    this.permitiendoAjusteOrigen = false;
    this.calleOrigen = '';
    this.carreraOrigen = '';
    this.direccionOrigenInput = '';
    this.coincidenciasOrigen = [];
    this.origenLayer.clearLayers();
    this.interseccionLayer.clearLayers();
    this.puntoOrigenMarker = undefined;
    this.pasoActivo = 'origen';
    this.actualizarMensajeBusqueda('Origen eliminado. Escribe o busca uno nuevo.', false);
  }

  limpiarDestinoSeleccionado(): void {
    if (this.trazandoRuta || this.rutaTrazada) {
      return;
    }

    this.destinoConfirmado = false;
    this.destinoDefinitivo = null;
    this.permitiendoAjusteDestino = false;
    this.calleDestino = '';
    this.carreraDestino = '';
    this.direccionDestinoInput = '';
    this.coincidenciasDestino = [];
    this.destinoLayer.clearLayers();
    this.interseccionLayer.clearLayers();
    this.puntoDestinoMarker = undefined;
    this.pasoActivo = this.origenConfirmado ? 'destino' : 'origen';
    this.actualizarMensajeBusqueda('Destino eliminado. Escribe o busca uno nuevo.', false);
  }

  cancelarPedido(): void {
    if (this.deliveryRouteFrameId) {
      cancelAnimationFrame(this.deliveryRouteFrameId);
      this.deliveryRouteFrameId = undefined;
    }

    this.rutaLayer.clearLayers();
    this.deliveryRouteMarker = undefined;
    this.deliveryRouteUses3D = false;
    this.deliveryRouteLine = undefined;
    this.esperandoDelivery = false;
    this.rutaTrazada = false;
    this.distanciaRutaKm = null;
    this.origenConfirmado = false;
    this.origenDefinitivo = null;
    this.destinoConfirmado = false;
    this.destinoDefinitivo = null;
    this.origenLayer.clearLayers();
    this.destinoLayer.clearLayers();
    this.interseccionLayer.clearLayers();
    this.puntoOrigenMarker = undefined;
    this.puntoDestinoMarker = undefined;
    this.permitiendoAjusteOrigen = false;
    this.permitiendoAjusteDestino = false;
    this.direccionOrigenInput = '';
    this.direccionDestinoInput = '';
    this.detallePedidoInput = '';
    this.metodoPago = 'efectivo';
    this.lugarPago = 'entrega';
    this.pasoActivo = 'origen';
    this.actualizarMensajeBusqueda('', false);
  }

  formularioPedidoListo(): boolean {
    return this.origenConfirmado && this.destinoConfirmado;
  }

  detallePedidoValido(): boolean {
    return this.detallePedidoInput.trim().length >= 8;
  }

  cerrarCartelBienvenida(): void {
    this.ocultarCartelBienvenidaConAnimacion();
  }

  private ocultarCartelBienvenidaConAnimacion(): void {
    if (!this.mostrarCartelBienvenida || this.cartelOcultando) {
      return;
    }

    this.cartelOcultando = true;
    window.setTimeout(() => {
      this.mostrarCartelBienvenida = false;
      this.cartelOcultando = false;
    }, 360);
  }

  private obtenerNombreClientePedido(): string {
    const nombre = this.usuarioActual?.nombre?.trim();
    if (nombre) {
      return nombre;
    }

    const correo = this.usuarioActual?.correo?.trim();
    if (correo) {
      return correo.split('@')[0];
    }

    return 'Cliente Mandao';
  }

  private construirResumenDireccionPedido(): string {
    const origen = this.obtenerEtiquetaDireccion('origen');
    const destino = this.obtenerEtiquetaDireccion('destino');
    return `Recoger en ${origen}. Entregar en ${destino}.`;
  }

  private obtenerEtiquetaDireccion(tipo: 'origen' | 'destino'): string {
    if (tipo === 'origen') {
      return this.direccionOrigenInput.trim() || this.construirConsultaDestino(this.calleOrigen, this.carreraOrigen) || 'origen confirmado';
    }

    return this.direccionDestinoInput.trim() || this.construirConsultaDestino(this.calleDestino, this.carreraDestino) || 'destino confirmado';
  }

  private construirDetallePedido(detalleBase: string): string {
    const metodoPago = this.formatearMetodoPago(this.metodoPago);
    const lugarPago = this.formatearLugarPago(this.lugarPago);
    return `${detalleBase}. Pago: ${metodoPago}. Se paga en ${lugarPago}.`;
  }

  private formatearMetodoPago(valor: 'efectivo' | 'transferencia'): string {
    if (valor === 'transferencia') {
      return 'transferencia';
    }
    return 'efectivo';
  }

  private formatearLugarPago(valor: 'recogida' | 'entrega' | 'anticipado'): string {
    if (valor === 'recogida') {
      return 'la recogida';
    }
    if (valor === 'anticipado') {
      return 'antes del recorrido';
    }
    return 'la entrega';
  }

  private iniciarAnimacionDeliveryEnRuta(puntosRuta: L.LatLng[], duracionMs: number): void {
    if (!this.map || puntosRuta.length < 2) {
      return;
    }

    const size = this.obtenerTamanoPersonajeActual();

    if (this.deliveryRouteFrameId) {
      cancelAnimationFrame(this.deliveryRouteFrameId);
      this.deliveryRouteFrameId = undefined;
    }

    if (this.deliveryRouteMarker) {
      this.rutaLayer.removeLayer(this.deliveryRouteMarker);
      this.deliveryRouteMarker = undefined;
    }

    if (!this.deliveryThreeSceneInitialized) {
      return;
    }

    this.deliveryThreeSceneService.setDisplaySize(size);
    const canvas3D = this.deliveryThreeSceneService.getCanvas();
    if (!canvas3D) {
      return;
    }

    this.deliveryRouteMarker = L.marker(puntosRuta[0], {
      icon: this.crearIcono3DDesdeCanvas(canvas3D, size),
      zIndexOffset: 1400,
    }).addTo(this.rutaLayer);
    this.registrarClicksTrucoMarcador3D(this.deliveryRouteMarker);
    this.deliveryRouteUses3D = true;

    this.aplicarVisibilidadPersonajesPorZoom();

    const distanciasAcumuladas: number[] = [0];
    for (let i = 1; i < puntosRuta.length; i++) {
      const tramo = puntosRuta[i - 1].distanceTo(puntosRuta[i]);
      distanciasAcumuladas.push(distanciasAcumuladas[i - 1] + tramo);
    }

    const distanciaTotal = distanciasAcumuladas[distanciasAcumuladas.length - 1];
    if (!Number.isFinite(distanciaTotal) || distanciaTotal <= 0) {
      this.deliveryRouteMarker.setLatLng(puntosRuta[puntosRuta.length - 1]);
      return;
    }

    const inicio = performance.now();
    let avisoCercaMostrado = false;

    const animar = (ahora: number) => {
      if (!this.deliveryRouteMarker) {
        this.deliveryRouteFrameId = undefined;
        return;
      }

      const progreso = Math.min((ahora - inicio) / duracionMs, 1);
      const distanciaObjetivo = distanciaTotal * progreso;

      let indice = 1;
      while (indice < distanciasAcumuladas.length && distanciasAcumuladas[indice] < distanciaObjetivo) {
        indice++;
      }

      if (indice >= distanciasAcumuladas.length) {
        const puntoFinal = puntosRuta[puntosRuta.length - 1];
        this.deliveryRouteMarker.setLatLng(puntoFinal);
        if (this.deliveryRouteLine) {
          this.deliveryRouteLine.setLatLngs([puntoFinal]);
        }
      } else {
        const inicioTramo = distanciasAcumuladas[indice - 1];
        const finTramo = distanciasAcumuladas[indice];
        const tramoDist = Math.max(finTramo - inicioTramo, 0.000001);
        const factor = (distanciaObjetivo - inicioTramo) / tramoDist;

        const p1 = puntosRuta[indice - 1];
        const p2 = puntosRuta[indice];
        const lat = p1.lat + (p2.lat - p1.lat) * factor;
        const lng = p1.lng + (p2.lng - p1.lng) * factor;
        const heading = this.calcularAnguloMovimiento(p1.lat, p1.lng, p2.lat, p2.lng);
        this.deliveryThreeSceneService.updateRotation(heading);
        this.deliveryRouteMarker.setLatLng([lat, lng]);

        if (this.deliveryRouteLine) {
          const rutaRestante: L.LatLng[] = [L.latLng(lat, lng), ...puntosRuta.slice(indice)];
          this.deliveryRouteLine.setLatLngs(rutaRestante);
        }
      }

      const distanciaRestante = distanciaTotal - distanciaObjetivo;
      if (!avisoCercaMostrado && distanciaRestante <= 180) {
        avisoCercaMostrado = true;
        this.actualizarMensajeBusqueda('Tu pedido esta cerca.', false);
      }

      if (progreso < 1) {
        this.deliveryRouteFrameId = requestAnimationFrame(animar);
        return;
      }

      this.deliveryRouteFrameId = undefined;
      if (this.deliveryRouteLine) {
        this.rutaLayer.removeLayer(this.deliveryRouteLine);
        this.deliveryRouteLine = undefined;
      }
      this.actualizarMensajeBusqueda('El delivery llego al destino.', false);
      void this.mostrarModalPedidoEnPuerta();
    };

    this.deliveryRouteFrameId = requestAnimationFrame(animar);
  }

  private registrarClicksTrucoMarcador3D(marker?: L.Marker): void {
    if (!marker) {
      return;
    }

    marker.off('click');
    marker.off('dblclick');
    marker.on('click', (event) => {
      L.DomEvent.stop(event);

      this.clicksTruco3D += 1;
      if (this.temporizadorClicksTruco3DId) {
        window.clearTimeout(this.temporizadorClicksTruco3DId);
      }

      this.temporizadorClicksTruco3DId = window.setTimeout(() => {
        this.clicksTruco3D = 0;
        this.temporizadorClicksTruco3DId = undefined;
      }, 1700);

      if (this.clicksTruco3D < 5) {
        return;
      }

      this.clicksTruco3D = 0;
      if (this.temporizadorClicksTruco3DId) {
        window.clearTimeout(this.temporizadorClicksTruco3DId);
        this.temporizadorClicksTruco3DId = undefined;
      }

      if (this.visor3DAbierto) {
        this.cerrarVisor3D();
      } else {
        this.abrirVisor3D();
      }
    });
  }

  abrirVisor3D(): void {
    if (!this.threeSceneInitialized || this.visor3DAbierto) {
      return;
    }

    this.visor3DAbierto = true;
    this.sliderYaw = 0;
    this.sliderTilt = 0;
    this.ultimoYawSlider = 0;
    this.ultimoTiltSlider = 0;

    // Congelar órbita de cámara para permitir rotación libre en el visor
    this.threeSceneService.setCameraFollow(false);
    // Al abrir el visor, el personaje siempre mira al usuario.
    this.threeSceneService.faceCamera();

    this.map?.dragging.disable();
    this.map?.doubleClickZoom.disable();
    this.map?.scrollWheelZoom.disable();

    const size = Math.max(260, Math.floor(Math.min(window.innerWidth, window.innerHeight) - 56));
    this.threeSceneService.setDisplaySize(size);
    this.threeSceneService.resumeAnimation();

    setTimeout(() => {
      const host = this.visor3DHost?.nativeElement;
      const canvas = this.threeSceneService.getCanvas();
      if (!host || !canvas) {
        return;
      }

      host.innerHTML = '';
      host.appendChild(canvas);
    }, 0);
  }

  cerrarVisor3D(forzar = false): void {
    if (!this.visor3DAbierto && !forzar) {
      return;
    }

    this.visor3DAbierto = false;
    this.sliderYaw = 0;
    this.sliderTilt = 0;
    this.ultimoYawSlider = 0;
    this.ultimoTiltSlider = 0;

    this.map?.dragging.enable();
    this.map?.doubleClickZoom.enable();
    this.map?.scrollWheelZoom.enable();

    this.threeSceneService.setTilt(0);
    // Reactivar órbita de cámara siguiendo el heading del personaje
    this.threeSceneService.setCameraFollow(true);
    this.threeSceneService.setDisplaySize(this.obtenerTamanoPersonajePrincipal3D());

    // Reatachar canvas al marcador activo luego de cerrar el visor fullscreen.
    this.actualizarTamanoPersonajesPorZoom();
  }

  onYawSliderChange(valor: number | string): void {
    const siguiente = Number(valor);
    if (!Number.isFinite(siguiente)) {
      return;
    }

    const delta = siguiente - this.ultimoYawSlider;
    this.ultimoYawSlider = siguiente;
    this.sliderYaw = siguiente;
    this.threeSceneService.nudgeYaw(delta);
    this.logAjusteVisor3D('yaw');
  }

  onTiltSliderChange(valor: number | string): void {
    const siguiente = Number(valor);
    if (!Number.isFinite(siguiente)) {
      return;
    }

    const delta = siguiente - this.ultimoTiltSlider;
    this.ultimoTiltSlider = siguiente;
    this.sliderTilt = siguiente;
    // Invertido para que arriba = inclinar hacia atrás y abajo = hacia adelante.
    this.threeSceneService.nudgeTilt(-delta);
    this.logAjusteVisor3D('tilt');
  }

  private logAjusteVisor3D(source: 'yaw' | 'tilt'): void {
    if (!this.visor3DAbierto) {
      return;
    }

    const orientacion = this.threeSceneService.getOrientationDegrees();
    const yaw = Math.round(orientacion.yaw * 100) / 100;
    const tilt = Math.round(orientacion.tilt * 100) / 100;

    console.log('[Ajuste3DUsuario]', {
      source,
      yaw,
      tilt,
      sliderYaw: this.sliderYaw,
      sliderTilt: this.sliderTilt,
    });
  }

  private async mostrarModalPedidoEnPuerta(): Promise<void> {
    const alerta = await this.alertController.create({
      header: 'Pedido listo',
      message: 'Tu pedido esta en la puerta.',
      buttons: ['Aceptar'],
      backdropDismiss: false,
    });

    await alerta.present();
  }

  private parsearCruce(texto: string): { calle: string; carrera: string } | null {
    const base = texto
      .trim()
      .toLowerCase()
      .replace(/[;,/]+/g, ' con ')
      .replace(/\s+#\s*/g, ' con ')
      .replace(/(\d)\s*-\s*(\d)/g, '$1 con $2')
      .replace(/\s+/g, ' ')
      .trim();

    if (!base) {
      return null;
    }

    const partesConConector = base.split(/\s+(?:con|y|esquina(?:\s+con)?)\s+/i).filter((x) => x.trim().length > 0);
    if (partesConConector.length >= 2) {
      const izquierda = partesConConector[0];
      const derecha = partesConConector.slice(1).join(' ').trim();
      const viaA = this.normalizarVia(izquierda, 'calle');
      const viaB = this.normalizarVia(derecha, 'carrera');
      if (viaA && viaB) {
        return { calle: viaA, carrera: viaB };
      }
    }

    const separadaPorSegundaVia = this.separarPorSegundaVia(base);
    if (separadaPorSegundaVia) {
      const viaA = this.normalizarVia(separadaPorSegundaVia.primera, 'calle');
      const viaB = this.normalizarVia(separadaPorSegundaVia.segunda, 'carrera');
      if (viaA && viaB) {
        return { calle: viaA, carrera: viaB };
      }
    }

    const numeros = base.match(/\d+[a-z]?/gi) || [];
    if (numeros.length >= 2) {
      const tipoDetectado = this.inferirTipoVia(base, 'calle');
      const tipoSecundario: TipoVia = tipoDetectado === 'carrera' ? 'calle' : 'carrera';
      const viaA = this.normalizarVia(`${this.formatearTipoVia(tipoDetectado)} ${numeros[0]}`, tipoDetectado);
      const viaB = this.normalizarVia(`${this.formatearTipoVia(tipoSecundario)} ${numeros[1]}`, tipoSecundario);
      if (viaA && viaB) {
        return { calle: viaA, carrera: viaB };
      }
    }

    return null;
  }

  private separarPorSegundaVia(texto: string): { primera: string; segunda: string } | null {
    const regex = /\b(calle|cll|cl\.?|carrera|cra|crr|kr|k\b|transversal|transv|tv\.?|diagonal|diag|dg\.?|avenida|av\.?|avda|autopista|aut\.?|auto)\b/gi;
    const matches: RegExpExecArray[] = [];
    let actual = regex.exec(texto);
    while (actual) {
      matches.push(actual);
      actual = regex.exec(texto);
    }
    if (matches.length < 2) {
      return null;
    }

    const second = matches[1];
    const indice = second.index ?? -1;
    if (indice <= 0 || indice >= texto.length) {
      return null;
    }

    const primera = texto.slice(0, indice).trim();
    const segunda = texto.slice(indice).trim();
    if (!primera || !segunda) {
      return null;
    }

    return { primera, segunda };
  }

  private actualizarMensajeBusqueda(mensaje: string, esError: boolean): void {
    if (this.temporizadorMensajeId) {
      window.clearTimeout(this.temporizadorMensajeId);
      this.temporizadorMensajeId = undefined;
    }
    if (this.temporizadorMensajeOcultadoId) {
      window.clearTimeout(this.temporizadorMensajeOcultadoId);
      this.temporizadorMensajeOcultadoId = undefined;
    }

    this.busquedaMensajeOcultando = false;
    this.busquedaMensaje = mensaje;
    this.busquedaError = esError;

    if (!mensaje.trim()) {
      return;
    }

    this.temporizadorMensajeId = window.setTimeout(() => {
      this.busquedaMensajeOcultando = true;
      this.temporizadorMensajeOcultadoId = window.setTimeout(() => {
        this.busquedaMensaje = '';
        this.busquedaMensajeOcultando = false;
        this.temporizadorMensajeOcultadoId = undefined;
      }, 340);
      this.temporizadorMensajeId = undefined;
    }, 4000);
  }

  private async obtenerUbicacionActualComoOrigen(): Promise<L.LatLng | null> {
    if (this.ubicacionActual) {
      return this.ubicacionActual;
    }

    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(null);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const punto = L.latLng(position.coords.latitude, position.coords.longitude);
          this.ubicacionActual = punto;
          this.actualizarContextoUbicacion(punto).catch((error) => {
            console.warn('No se pudo resolver el contexto local:', error);
          });
          resolve(punto);
        },
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }

  private async geocodificarDireccion(direccion: string, sesgoLocal: boolean): Promise<L.LatLng | null> {
    const cacheKey = `${direccion}::${sesgoLocal ? 'local' : 'global'}::${this.ciudadActual}`;
    if (this.geocodeCache.has(cacheKey)) {
      const cache = this.geocodeCache.get(cacheKey) ?? null;
      console.log('[Geo] Cache hit:', cacheKey, cache);
      return cache;
    }

    const consultas = this.construirConsultasGeocoding(direccion, sesgoLocal);

    console.log('[Geo] Entrada original:', direccion);
    console.log('[Geo] Ciudad detectada:', this.ciudadActual || '(sin ciudad)');
    console.log('[Geo] Consultas generadas:', consultas.map((item) => item.consulta));

    for (const intento of consultas) {
      const resultado = await this.consultarNominatim(intento.consulta, intento.usarVistaLocal);
      if (!resultado) {
        continue;
      }

      this.geocodeCache.set(cacheKey, resultado);
      return resultado;
    }

    this.geocodeCache.set(cacheKey, null);
    return null;
  }

  private construirConsultaDestino(calleParam = this.calleDestino, carreraParam = this.carreraDestino): string {
    const calleNormalizada = this.normalizarVia(calleParam, 'calle');
    const carreraNormalizada = this.normalizarVia(carreraParam, 'carrera');

    return `${calleNormalizada} con ${carreraNormalizada}`;
  }

  private construirClaveGeocodeCanonica(consulta: string, sesgoLocal: boolean, prefijo = 'geo'): string {
    const clave = consulta
      .toLowerCase()
      .replace(/\bcalle\b/g, 'cll')
      .replace(/\bcarrera\b/g, 'cra')
      .replace(/\btransversal\b/g, 'tv')
      .replace(/\bdiagonal\b/g, 'dg')
      .replace(/\bavenida\b/g, 'av')
      .replace(/\bautopista\b/g, 'aut')
      .replace(/\s+/g, ' ')
      .trim();

    return `${prefijo}::${clave}::${sesgoLocal ? 'local' : 'global'}::${this.ciudadActual}`;
  }

  private async buscarPuntoRapidoPorCruce(calleParam = this.calleDestino, carreraParam = this.carreraDestino): Promise<L.LatLng | null> {
    const consultaBase = this.construirConsultaDestino(calleParam, carreraParam);
    const sufijoCiudad = this.ciudadActual ? `, ${this.ciudadActual}, Colombia` : ', Colombia';
    const consulta = `${consultaBase}${sufijoCiudad}`;
    const cacheKey = this.construirClaveGeocodeCanonica(consultaBase, true, 'fast');
    if (this.geocodeCache.has(cacheKey)) {
      return this.geocodeCache.get(cacheKey) ?? null;
    }

    const candidatos = await this.consultarNominatimCandidatos(consulta, true, 2800, 1);
    const mejor = candidatos[0]?.punto ?? null;
    this.geocodeCache.set(cacheKey, mejor);
    return mejor;
  }

  private async buscarPuntoDirectoExperimental(texto: string): Promise<L.LatLng | null> {
    const base = texto.trim();
    if (!base || base.length < 5) {
      return null;
    }

    const sufijoCiudad = this.ciudadActual ? `, ${this.ciudadActual}, Colombia` : ', Colombia';
    const consulta = `${base}${sufijoCiudad}`;
    const cacheKey = this.construirClaveGeocodeCanonica(base, true, 'direct');
    if (this.geocodeCache.has(cacheKey)) {
      return this.geocodeCache.get(cacheKey) ?? null;
    }

    const candidatos = await this.consultarNominatimCandidatos(consulta, true, 2800, 1);
    const mejor = candidatos[0]?.punto ?? null;
    this.geocodeCache.set(cacheKey, mejor);
    return mejor;
  }

  private construirConsultasGeocoding(direccion: string, sesgoLocal: boolean): Array<{ consulta: string; usarVistaLocal: boolean }> {
    const base = direccion.trim();
    const consultas: Array<{ consulta: string; usarVistaLocal: boolean }> = [];

    if (sesgoLocal && this.ciudadActual) {
      consultas.push({ consulta: `${base}, ${this.ciudadActual}, Colombia`, usarVistaLocal: true });
    }

    consultas.push({ consulta: `${base}, Colombia`, usarVistaLocal: sesgoLocal });
    consultas.push({ consulta: base, usarVistaLocal: sesgoLocal });

    const alternativaCruce = base.replace(/\s+con\s+/i, ' y ');
    if (alternativaCruce !== base) {
      if (sesgoLocal && this.ciudadActual) {
        consultas.push({ consulta: `${alternativaCruce}, ${this.ciudadActual}, Colombia`, usarVistaLocal: true });
      }
      consultas.push({ consulta: `${alternativaCruce}, Colombia`, usarVistaLocal: sesgoLocal });
      consultas.push({ consulta: alternativaCruce, usarVistaLocal: sesgoLocal });
    }

    return consultas.filter((item, index, arr) => arr.findIndex((x) => x.consulta === item.consulta && x.usarVistaLocal === item.usarVistaLocal) === index);
  }

  private async consultarNominatim(consulta: string, usarVistaLocal: boolean): Promise<L.LatLng | null> {
    const cacheKey = this.construirClaveGeocodeCanonica(consulta, usarVistaLocal);
    if (this.geocodeCache.has(cacheKey)) {
      return this.geocodeCache.get(cacheKey) ?? null;
    }

    const radioMaximo = usarVistaLocal ? 4500 : 9000;
    const candidatos = await this.consultarNominatimCandidatos(consulta, usarVistaLocal, radioMaximo, 1);
    const mejor = candidatos[0]?.punto ?? null;
    this.geocodeCache.set(cacheKey, mejor);
    return mejor;
  }

  private async buscarCoincidenciasDestino(consulta: string): Promise<Array<{ punto: L.LatLng; etiqueta: string; distancia: string }>> {
    const consultas = this.construirConsultasGeocoding(consulta, true).slice(0, 1);
    const unicos = new Map<string, NominatimCandidate>();

    for (const intento of consultas) {
      const candidatos = await this.consultarNominatimCandidatos(intento.consulta, intento.usarVistaLocal, 2800, 8);
      for (const candidato of candidatos) {
        const llave = `${candidato.punto.lat.toFixed(5)}:${candidato.punto.lng.toFixed(5)}`;
        const existente = unicos.get(llave);
        if (!existente || candidato.puntaje > existente.puntaje) {
          unicos.set(llave, candidato);
        }
      }
    }

    return Array.from(unicos.values())
      .sort((a, b) => {
        if (b.puntaje !== a.puntaje) {
          return b.puntaje - a.puntaje;
        }
        return a.distancia - b.distancia;
      })
      .slice(0, 5)
      .map((item) => ({
        punto: item.punto,
        etiqueta: this.construirEtiquetaCoincidencia(item.feature),
        distancia: this.formatearDistancia(item.distancia),
      }));
  }

  private async buscarInterseccionNominatimAproximada(calleParam = this.calleDestino, carreraParam = this.carreraDestino): Promise<L.LatLng | null> {
    const calle = this.normalizarVia(calleParam, 'calle');
    const carrera = this.normalizarVia(carreraParam, 'carrera');
    const sufijoCiudad = this.ciudadActual ? `, ${this.ciudadActual}, Colombia` : ', Colombia';

    const consultasCalle = [
      `${calle}${sufijoCiudad}`,
      `${this.abreviarVia(calle, 'calle')}${sufijoCiudad}`,
      `${calle}, Colombia`,
    ];

    const consultasCarrera = [
      `${carrera}${sufijoCiudad}`,
      `${this.abreviarVia(carrera, 'carrera')}${sufijoCiudad}`,
      `${carrera}, Colombia`,
    ];

    const [candidatosCalle, candidatosCarrera] = await Promise.all([
      this.buscarMejoresViasNominatim(consultasCalle),
      this.buscarMejoresViasNominatim(consultasCarrera),
    ]);

    if (!candidatosCalle.length || !candidatosCarrera.length) {
      return null;
    }

    let mejor: { punto: L.LatLng; score: number } | null = null;

    for (const viaCalle of candidatosCalle) {
      for (const viaCarrera of candidatosCarrera) {
        const distanciaEntreVias = viaCalle.punto.distanceTo(viaCarrera.punto);
        if (distanciaEntreVias > 1600) {
          continue;
        }

        const medio = L.latLng(
          (viaCalle.punto.lat + viaCarrera.punto.lat) / 2,
          (viaCalle.punto.lng + viaCarrera.punto.lng) / 2
        );

        const distanciaUsuario = this.ubicacionActual ? medio.distanceTo(this.ubicacionActual) : 0;
        const score = viaCalle.puntaje + viaCarrera.puntaje - distanciaEntreVias * 0.03 - distanciaUsuario * 0.008;

        if (!mejor || score > mejor.score) {
          mejor = { punto: medio, score };
        }
      }
    }

    return mejor?.punto ?? null;
  }

  private async buscarMejoresViasNominatim(consultas: string[]): Promise<NominatimCandidate[]> {
    const unicos = new Map<string, NominatimCandidate>();

    for (const consulta of consultas) {
      const candidatos = await this.consultarNominatimCandidatos(consulta, true, 8000, 8);
      for (const candidato of candidatos) {
        const llave = `${candidato.punto.lat.toFixed(5)}:${candidato.punto.lng.toFixed(5)}`;
        const existente = unicos.get(llave);
        if (!existente || candidato.puntaje > existente.puntaje) {
          unicos.set(llave, candidato);
        }
      }
    }

    return Array.from(unicos.values())
      .sort((a, b) => b.puntaje - a.puntaje)
      .slice(0, 8);
  }

  private abreviarVia(textoVia: string, tipo: 'calle' | 'carrera'): string {
    const tipoDetectado = this.inferirTipoVia(textoVia, tipo);

    if (tipoDetectado === 'calle') {
      return textoVia.replace(/^calle\s+/i, 'Cl ');
    }

    if (tipoDetectado === 'carrera') {
      return textoVia.replace(/^carrera\s+/i, 'Cra ');
    }

    if (tipoDetectado === 'transversal') {
      return textoVia.replace(/^transversal\s+/i, 'Tv ');
    }

    if (tipoDetectado === 'diagonal') {
      return textoVia.replace(/^diagonal\s+/i, 'Dg ');
    }

    if (tipoDetectado === 'avenida') {
      return textoVia.replace(/^avenida\s+/i, 'Av ');
    }

    return textoVia;
  }

  private async consultarNominatimCandidatos(
    consulta: string,
    usarVistaLocal: boolean,
    radioMaximo: number,
    limiteResultados: number
  ): Promise<NominatimCandidate[]> {
    const params = new URLSearchParams({
      q: consulta,
      format: 'jsonv2',
      addressdetails: '1',
      countrycodes: 'co',
      limit: '12',
    });

    const usarLimiteEstricto = usarVistaLocal && this.ubicacionActual;
    if (usarLimiteEstricto && this.ubicacionActual) {
      const deltaLat = 0.06;
      const deltaLng = 0.06;
      const left = this.ubicacionActual.lng - deltaLng;
      const right = this.ubicacionActual.lng + deltaLng;
      const top = this.ubicacionActual.lat + deltaLat;
      const bottom = this.ubicacionActual.lat - deltaLat;
      params.set('viewbox', `${left},${top},${right},${bottom}`);
      params.set('bounded', '1');
    }

    const requestNominatim = async (url: string): Promise<Response> =>
      this.ejecutarConLimiteNominatim(() =>
        fetch(url, {
          headers: {
            'Accept-Language': 'es',
          },
        })
      );

    const url = `https://nominatim.openstreetmap.org/search?${params.toString()}`;
    this.logGeocoding('[Nominatim] Fetch URL:', url);

    let response = await requestNominatim(url);
    if (!response.ok) {
      this.logGeocoding('[Nominatim] Respuesta HTTP invalida:', response.status, consulta, 'usarVistaLocal=', usarVistaLocal);
      return [];
    }

    let data: NominatimFeature[] = await response.json();

    if (!data.length && usarLimiteEstricto) {
      params.delete('bounded');
      const urlReintento = `https://nominatim.openstreetmap.org/search?${params.toString()}`;
      this.logGeocoding('[Nominatim] Reintento sin bounded:', urlReintento);
      response = await requestNominatim(urlReintento);
      if (response.ok) {
        data = await response.json();
      }
    }

    this.logGeocoding('[Nominatim] Resultados para consulta:', consulta, data || []);

    const candidatos = (data || [])
      .filter((item) => typeof item.lat === 'string' && typeof item.lon === 'string')
      .map((item) => {
        const lat = Number(item.lat);
        const lon = Number(item.lon);
        const punto = typeof lat === 'number' && typeof lon === 'number' ? L.latLng(lat, lon) : null;
        const distancia = punto && this.ubicacionActual ? punto.distanceTo(this.ubicacionActual) : Number.POSITIVE_INFINITY;
        return {
          feature: item,
          punto,
          distancia,
          puntaje: this.calcularPuntajeNominatim(item, consulta, distancia, usarVistaLocal, radioMaximo),
        };
      })
      .filter((item) => item.punto)
      .filter((item) => item.puntaje > Number.NEGATIVE_INFINITY)
      .sort((a, b) => b.puntaje - a.puntaje)
      .slice(0, limiteResultados) as NominatimCandidate[];

    this.logGeocoding(
      '[Nominatim] Candidatos filtrados:',
      candidatos.map((item) => ({
        nombre: item.feature.display_name || item.feature.address?.road || '(sin nombre)',
        tipo: item.feature.class || '(sin tipo)',
        valor: item.feature.type || '(sin valor)',
        distancia: Number.isFinite(item.distancia) ? Math.round(item.distancia) : null,
        puntaje: item.puntaje,
      }))
    );

    return candidatos;
  }

  private calcularPuntajeNominatim(feature: NominatimFeature, consulta: string, distancia: number, usarVistaLocal: boolean, radioMaximo: number): number {
    const address = feature.address || {};
    const tipoBase = `${feature.class || ''} ${feature.type || ''}`.toLowerCase();
    const nombre = `${feature.display_name || ''} ${address.road || ''} ${address.house_number || ''}`.toLowerCase();
    const consultaNormalizada = consulta.toLowerCase();
    const numerosConsulta = this.extraerNumerosVia(consultaNormalizada);
    const esCruce = /\b(con|y)\b/.test(consultaNormalizada);

    if (/(shop|amenity|tourism|office|leisure|craft)/.test(tipoBase)) {
      return Number.NEGATIVE_INFINITY;
    }

    let puntaje = 0;

    if (numerosConsulta.length) {
      const coincidenciasNumericas = this.contarCoincidenciasNumericas(nombre, numerosConsulta);
      if (esCruce && coincidenciasNumericas === 0) {
        return Number.NEGATIVE_INFINITY;
      }
      if (!esCruce && coincidenciasNumericas < numerosConsulta.length) {
        return Number.NEGATIVE_INFINITY;
      }
      if (coincidenciasNumericas >= 1) {
        puntaje += 10;
      }
      if (coincidenciasNumericas >= 2) {
        puntaje += 16;
      }
    }

    if (/(highway|road|street|residential|tertiary|secondary|primary|path)/.test(tipoBase)) {
      puntaje += 50;
    }

    if (address.road || address.pedestrian) {
      puntaje += 20;
    }

    if (nombre.includes('calle') || nombre.includes('carrera') || nombre.includes('cll') || nombre.includes('cra')) {
      puntaje += 12;
    }

    if (this.coincideConConsulta(nombre, consultaNormalizada)) {
      puntaje += 25;
    }

    if (typeof feature.importance === 'number') {
      puntaje += Math.max(0, Math.min(15, feature.importance * 20));
    }

    if (usarVistaLocal && this.ciudadActual) {
      const ubicacionTexto = `${address.city || ''} ${address.town || ''} ${address.village || ''} ${address.county || ''} ${address.state || ''}`.toLowerCase();
      if (ubicacionTexto.includes(this.ciudadActual.toLowerCase())) {
        puntaje += 10;
      }
    }

    if (Number.isFinite(distancia)) {
      if (distancia > radioMaximo) {
        return Number.NEGATIVE_INFINITY;
      }
      if (distancia <= 800) {
        puntaje += 25;
      } else if (distancia <= 1800) {
        puntaje += 15;
      } else if (distancia <= 3500) {
        puntaje += 8;
      } else {
        puntaje -= Math.min(20, distancia / 400);
      }
    }

    return puntaje;
  }

  private extraerNumerosVia(texto: string): string[] {
    const matches = texto.match(/[0-9]+[a-z]?/gi) || [];
    return matches.map((item) => item.toLowerCase());
  }

  private coincidenNumerosVia(texto: string, numeros: string[]): boolean {
    return numeros.every((numero) => {
      const regex = new RegExp(`(^|[^a-z0-9])${numero}([^a-z0-9]|$)`, 'i');
      return regex.test(texto);
    });
  }

  private contarCoincidenciasNumericas(texto: string, numeros: string[]): number {
    return numeros.reduce((total, numero) => {
      const regex = new RegExp(`(^|[^a-z0-9])${numero}([^a-z0-9]|$)`, 'i');
      return regex.test(texto) ? total + 1 : total;
    }, 0);
  }

  private coincideConConsulta(nombre: string, consulta: string): boolean {
    const tokens = consulta
      .split(/[^a-z0-9]+/i)
      .map((item) => item.trim())
      .filter((item) => item.length >= 2);

    const tokensClave = tokens.filter((item) => /^(calle|carrera|cll|cra|crr|[0-9]+[a-z]?)$/i.test(item));
    const base = tokensClave.length ? tokensClave : tokens;

    return base.every((item) => nombre.includes(item.toLowerCase()));
  }

  private construirEtiquetaCoincidencia(feature: NominatimFeature): string {
    const address = feature.address || {};
    const partes = [
      address.road || address.pedestrian || feature.display_name || 'Punto aproximado',
      address.house_number || '',
      address.suburb || address.neighbourhood || address.city || address.town || address.county || ''
    ]
      .map((item) => (item || '').trim())
      .filter((item) => !!item);

    return partes.join(' - ');
  }

  private async ejecutarConLimiteNominatim<T>(tarea: () => Promise<T>): Promise<T> {
    let resultado: T;
    this.nominatimQueue = this.nominatimQueue.then(async () => {
      const ahora = Date.now();
      const espera = Math.max(0, this.siguienteRequestNominatim - ahora);
      if (espera > 0) {
        await this.esperar(espera);
      }

      this.siguienteRequestNominatim = Date.now() + 1100;
      resultado = await tarea();
    });

    await this.nominatimQueue;
    return resultado!;
  }

  private esperar(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private formatearDistancia(distancia: number): string {
    if (!Number.isFinite(distancia)) {
      return 'distancia no disponible';
    }

    if (distancia < 1000) {
      return `${Math.round(distancia)} m`;
    }

    return `${(distancia / 1000).toFixed(1)} km`;
  }

  private normalizarVia(valor: string, tipo: 'calle' | 'carrera' | TipoVia): string {
    const tipoDetectado = this.inferirTipoVia(valor, tipo as TipoVia);
    const limpio = valor
      .trim()
      .toLowerCase()
      .replace(/^(calle|cll|cl\.?|carrera|cra|crr|kr|k\b|transversal|transv|tv\.?|diagonal|diag|dg\.?|avenida|av\.?|avda|autopista|aut\.?|auto)\s*/i, '')
      .replace(/^(con|y|#)\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim();

    return `${this.formatearTipoVia(tipoDetectado)} ${limpio}`.trim();
  }

  private inferirTipoVia(valor: string, fallback: TipoVia): TipoVia {
    const texto = valor.toLowerCase();
    if (/\b(calle|cll|cl\.)\b/.test(texto)) {
      return 'calle';
    }
    if (/\b(carrera|cra|crr|kr|k)\b/.test(texto)) {
      return 'carrera';
    }
    if (/\b(transversal|transv|tv\.)\b/.test(texto)) {
      return 'transversal';
    }
    if (/\b(diagonal|diag|dg\.)\b/.test(texto)) {
      return 'diagonal';
    }
    if (/\b(avenida|av|avda)\b/.test(texto)) {
      return 'avenida';
    }
    if (/\b(autopista|aut|auto)\b/.test(texto)) {
      return 'autopista';
    }
    return fallback;
  }

  private formatearTipoVia(tipo: TipoVia): string {
    if (tipo === 'calle') {
      return 'Calle';
    }
    if (tipo === 'carrera') {
      return 'Carrera';
    }
    if (tipo === 'transversal') {
      return 'Transversal';
    }
    if (tipo === 'diagonal') {
      return 'Diagonal';
    }
    if (tipo === 'avenida') {
      return 'Avenida';
    }
    return 'Autopista';
  }

  private pintarOrigenAproximado(origen: L.LatLng): void {
    this.permitiendoAjusteOrigen = true;
    this.origenConfirmado = false;
    this.origenDefinitivo = null;
    this.interseccionLayer.clearLayers();

    this.origenLayer.clearLayers();

    if (this.puntoOrigenMarker) {
      this.origenLayer.removeLayer(this.puntoOrigenMarker);
    }

    this.puntoOrigenMarker = L.marker(origen, {
      title: 'Origen',
      icon: destinationMarkerIcon,
      draggable: true,
      autoPan: true,
      zIndexOffset: 1200,
    }).bindPopup('Origen aproximado').addTo(this.origenLayer);

    this.puntoDestinoMarker?.setZIndexOffset(0);

    this.puntoOrigenMarker.on('dragend', () => {
      if (!this.permitiendoAjusteOrigen || !this.puntoOrigenMarker) {
        return;
      }
      const nuevo = this.puntoOrigenMarker.getLatLng();
      this.origenConfirmado = false;
      this.origenDefinitivo = null;
      this.map?.setView(nuevo, 16);
      this.actualizarMensajeBusqueda('Origen movido. Confirma para fijar el punto definitivo.', false);
    });

    this.map?.setView(origen, 16);
  }

  private pintarDestinoAproximado(destino: L.LatLng, conservarLineas = false): void {
    this.permitiendoAjusteDestino = true;
    this.destinoConfirmado = false;
    this.destinoDefinitivo = null;

    if (!conservarLineas) {
      this.destinoLayer.clearLayers();
    }

    if (this.puntoDestinoMarker) {
      this.destinoLayer.removeLayer(this.puntoDestinoMarker);
    }

    this.puntoDestinoMarker = L.marker(destino, {
      title: 'Destino',
      icon: destinationMarkerIcon,
      draggable: true,
      autoPan: true,
      zIndexOffset: 1200,
    }).bindPopup('Destino aproximado').addTo(this.destinoLayer);

    this.puntoOrigenMarker?.setZIndexOffset(0);

    this.puntoDestinoMarker.on('dragend', () => {
      if (!this.permitiendoAjusteDestino || !this.puntoDestinoMarker) {
        return;
      }
      const nuevo = this.puntoDestinoMarker.getLatLng();
      this.destinoConfirmado = false;
      this.destinoDefinitivo = null;
      this.map?.setView(nuevo, 16);
      this.actualizarMensajeBusqueda('Marcador movido manualmente. Confirma para fijar el destino definitivo.', false);
    });

    this.map?.setView(destino, 16);
  }

  private ajustarDestinoManual(destino: L.LatLng): void {
    if (!this.permitiendoAjusteDestino || !this.map) {
      return;
    }

    this.pintarDestinoAproximado(destino);
    this.actualizarMensajeBusqueda('Destino ajustado manualmente. Puedes seguir moviendolo tocando el mapa.', false);
  }

  private ajustarOrigenManual(origen: L.LatLng): void {
    if (!this.permitiendoAjusteOrigen || !this.map) {
      return;
    }

    this.pintarOrigenAproximado(origen);
    this.actualizarMensajeBusqueda('Origen ajustado manualmente. Puedes seguir moviendolo tocando el mapa.', false);
  }

  private async buscarInterseccionAproximada(calleParam = this.calleDestino, carreraParam = this.carreraDestino): Promise<L.LatLng | null> {
    if (!this.ubicacionActual) {
      return null;
    }

    if (this.overpassConsultaInvalida) {
      return null;
    }

    const calleRegex = this.construirRegexVia(calleParam, 'calle');
    const carreraRegex = this.construirRegexVia(carreraParam, 'carrera');

    this.logGeocoding('[Overpass] Regex calle:', calleRegex);
    this.logGeocoding('[Overpass] Regex carrera:', carreraRegex);

    const radios = [2500, 5000, 9000, 14000];
    for (const radio of radios) {
      const [viasCalle, viasCarrera] = await Promise.all([
        this.consultarViasOverpass(calleRegex, radio),
        this.consultarViasOverpass(carreraRegex, radio)
      ]);

      if (this.overpassConsultaInvalida) {
        return null;
      }

      this.logGeocoding(
        '[Overpass] Intento radio:',
        radio,
        'vias calle:',
        viasCalle.length,
        'vias carrera:',
        viasCarrera.length
      );

      if (!viasCalle.length || !viasCarrera.length) {
        continue;
      }

      const interseccion = this.encontrarMejorInterseccion(viasCalle, viasCarrera);
      if (!interseccion) {
        continue;
      }

      this.dibujarViasInterseccion(viasCalle, viasCarrera);
      return interseccion;
    }

    return null;
  }

  private async consultarViasOverpass(regexNombre: string, radioMetros: number): Promise<Array<{ nombre: string; puntos: L.LatLng[] }>> {
    if (!this.ubicacionActual) {
      return [];
    }

    if (this.overpassConsultaInvalida) {
      return [];
    }

    const consulta = `[out:json][timeout:18];
      way(around:${radioMetros},${this.ubicacionActual.lat},${this.ubicacionActual.lng})["highway"]["name"~"${regexNombre}",i];
      out geom tags;`;

    this.logGeocoding('[Overpass] Query:', consulta);

    const response = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=UTF-8'
      },
      body: consulta
    });

    if (!response.ok) {
      if (response.status === 400) {
        this.overpassConsultaInvalida = true;
        if (!this.avisoOverpassDeshabilitadoMostrado) {
          console.warn('Overpass se desactivo para esta sesion por consulta invalida (HTTP 400). Se continua con Nominatim.');
          this.avisoOverpassDeshabilitadoMostrado = true;
        }
      } else {
        this.logGeocoding('[Overpass] HTTP invalido:', response.status, regexNombre);
      }
      return [];
    }

    const data: {
      elements?: Array<{
        type?: string;
        tags?: { name?: string };
        geometry?: Array<{ lat: number; lon: number }>;
      }>;
    } = await response.json();

    return (data.elements || [])
      .filter((elemento) => elemento.type === 'way' && Array.isArray(elemento.geometry) && elemento.geometry.length > 1)
      .map((elemento) => ({
        nombre: elemento.tags?.name || 'Via sin nombre',
        puntos: (elemento.geometry || []).map((punto) => L.latLng(punto.lat, punto.lon))
      }));
  }

  private construirRegexVia(valor: string, tipo: 'calle' | 'carrera'): string {
    const tipoDetectado = this.inferirTipoVia(valor, tipo);
    const limpio = valor
      .trim()
      .replace(/^(calle|cll|cl\.?|carrera|cra|crr|kr|k\b|transversal|transv|tv\.?|diagonal|diag|dg\.?|avenida|av\.?|avda|autopista|aut\.?|auto)\s*/i, '')
      .replace(/\s+/g, '')
      .toLowerCase();

    const numero = (limpio.match(/\d+/) || [''])[0];
    const sufijo = (limpio.match(/[a-z]+$/) || [''])[0];
    let prefijo = '(calle|cll|cl\\.?|cl)';
    if (tipoDetectado === 'carrera') {
      prefijo = '(carrera|cra|crr|kr|kra|k)';
    } else if (tipoDetectado === 'transversal') {
      prefijo = '(transversal|transv|tv\\.?|trv)';
    } else if (tipoDetectado === 'diagonal') {
      prefijo = '(diagonal|diag|dg\\.?)';
    } else if (tipoDetectado === 'avenida') {
      prefijo = '(avenida|av\\.?|avda)';
    } else if (tipoDetectado === 'autopista') {
      prefijo = '(autopista|aut\\.?|auto)';
    }
    const terminacion = '(?:\\s*(bis|sur|norte|este|oeste|oriental|occidental|n|s|e|o|w))?';

    if (!numero) {
      return `${prefijo}`;
    }

    return `(^|\\b)${prefijo}\\s*${numero}${sufijo ? `[a-z]*${sufijo}` : '[a-z]?'}${terminacion}(\\b|$)`;
  }

  private dibujarViasInterseccion(viasCalle: Array<{ nombre: string; puntos: L.LatLng[] }>, viasCarrera: Array<{ nombre: string; puntos: L.LatLng[] }>): void {
    this.interseccionLayer.clearLayers();

    viasCalle.forEach((via) => {
      L.polyline(via.puntos, {
        color: '#2563eb',
        weight: 4,
        opacity: 0.85
      }).addTo(this.interseccionLayer);
    });

    viasCarrera.forEach((via) => {
      L.polyline(via.puntos, {
        color: '#dc2626',
        weight: 4,
        opacity: 0.85
      }).addTo(this.interseccionLayer);
    });
  }

  private encontrarMejorInterseccion(
    viasCalle: Array<{ nombre: string; puntos: L.LatLng[] }>,
    viasCarrera: Array<{ nombre: string; puntos: L.LatLng[] }>
  ): L.LatLng | null {
    const candidatas: L.LatLng[] = [];

    for (const viaCalle of viasCalle) {
      for (const viaCarrera of viasCarrera) {
        const comun = this.buscarPuntoComun(viaCalle.puntos, viaCarrera.puntos);
        if (comun) {
          candidatas.push(comun);
          continue;
        }

        const geometrica = this.buscarInterseccionGeometrica(viaCalle.puntos, viaCarrera.puntos);
        if (geometrica) {
          candidatas.push(geometrica);
        }
      }
    }

    if (!candidatas.length) {
      return null;
    }

    if (!this.ubicacionActual) {
      return candidatas[0];
    }

    return candidatas.sort((a, b) => a.distanceTo(this.ubicacionActual as L.LatLng) - b.distanceTo(this.ubicacionActual as L.LatLng))[0];
  }

  private buscarPuntoComun(puntosA: L.LatLng[], puntosB: L.LatLng[]): L.LatLng | null {
    for (const puntoA of puntosA) {
      for (const puntoB of puntosB) {
        if (puntoA.distanceTo(puntoB) < 8) {
          return L.latLng((puntoA.lat + puntoB.lat) / 2, (puntoA.lng + puntoB.lng) / 2);
        }
      }
    }

    return null;
  }

  private buscarInterseccionGeometrica(puntosA: L.LatLng[], puntosB: L.LatLng[]): L.LatLng | null {
    for (let i = 0; i < puntosA.length - 1; i++) {
      for (let j = 0; j < puntosB.length - 1; j++) {
        const interseccion = this.interseccionSegmentos(puntosA[i], puntosA[i + 1], puntosB[j], puntosB[j + 1]);
        if (interseccion) {
          return interseccion;
        }
      }
    }

    return null;
  }

  private interseccionSegmentos(a1: L.LatLng, a2: L.LatLng, b1: L.LatLng, b2: L.LatLng): L.LatLng | null {
    const x1 = a1.lng;
    const y1 = a1.lat;
    const x2 = a2.lng;
    const y2 = a2.lat;
    const x3 = b1.lng;
    const y3 = b1.lat;
    const x4 = b2.lng;
    const y4 = b2.lat;

    const denominador = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (Math.abs(denominador) < 1e-12) {
      return null;
    }

    const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denominador;
    const u = ((x1 - x3) * (y1 - y2) - (y1 - y3) * (x1 - x2)) / denominador;

    if (t < 0 || t > 1 || u < 0 || u > 1) {
      return null;
    }

    const lng = x1 + t * (x2 - x1);
    const lat = y1 + t * (y2 - y1);
    return L.latLng(lat, lng);
  }

  private async actualizarContextoUbicacion(punto: L.LatLng): Promise<void> {
    const params = new URLSearchParams({
      lat: String(punto.lat),
      lon: String(punto.lng),
      format: 'jsonv2',
      addressdetails: '1',
      zoom: '14',
    });
    const url = `https://nominatim.openstreetmap.org/reverse?${params.toString()}`;
    this.logGeocoding('[Nominatim] Reverse URL:', url);
    const response = await this.ejecutarConLimiteNominatim(() =>
      fetch(url, {
        headers: {
          'Accept-Language': 'es',
        },
      })
    );

    if (!response.ok) {
      this.logGeocoding('[Nominatim] Reverse HTTP invalido:', response.status);
      return;
    }

    const data: {
      address?: {
        city?: string;
        town?: string;
        village?: string;
        county?: string;
        state?: string;
      };
    } = await response.json();

    const props = data.address;
    this.ciudadActual =
      props?.city ||
      props?.town ||
      props?.village ||
      props?.county ||
      props?.state ||
      '';

    this.logGeocoding('[Nominatim] Ciudad resuelta desde reverse:', this.ciudadActual || '(sin ciudad)');
  }

  private logGeocoding(...args: unknown[]): void {
    if (!this.debugGeocoding) {
      return;
    }
    console.log(...args);
  }

  async cargarInformacionUsuario(): Promise<void> {
    this.usuarioActual = await this.autenticacionService.obtenerUsuarioActual();
    this.modoIngresoSeleccionado = this.autenticacionService.obtenerModoIngreso();
    this.actualizarIndicadorPedidosHechos();

    if (this.modeloMarker3D) {
      const posicion = this.modeloMarker3D.getLatLng();
      this.actualizarMarcadorUbicacion(posicion.lat, posicion.lng);
    }
  }

  private actualizarIndicadorPedidosHechos(): void {
    const uid = this.usuarioActual?.uid;
    const nombreCliente = this.obtenerNombreClientePedido().trim().toLowerCase();

    const pedidosCliente = this.pedidos.filter((pedido) => {
      if (uid && pedido.clienteUid === uid) {
        return true;
      }
      if (!uid && nombreCliente) {
        return pedido.cliente.trim().toLowerCase() === nombreCliente;
      }
      return false;
    });

    this.cantidadPedidosHechos = pedidosCliente.length;
    this.hayPedidosHechos = this.cantidadPedidosHechos > 0;
  }

  private pintarPedidosEnMapa(): void {
    this.markersLayer.clearLayers();
  }

  private actualizarMarcadorUbicacion(lat: number, lng: number, heading?: number): void {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      console.warn('Se omitio actualizacion de marcador por coordenadas invalidas:', lat, lng);
      return;
    }

    this.ubicacionActual = L.latLng(lat, lng);

    if (!this.threeSceneInitialized) {
      return;
    }

    if (this.esModoUsuarioParticular()) {
      this.colocarMarcador3DEnMapa(lat, lng, 0);
      this.aplicarPoseFijaUsuario();
      this.logPoseUsuarioEnMapa(lat, lng);
      return;
    }

    const h = heading ?? (this.ultimoMovimiento
      ? Math.atan2(this.ultimoMovimiento.deltaLat, this.ultimoMovimiento.deltaLng) * 180 / Math.PI
      : 0);
    this.colocarMarcador3DEnMapa(lat, lng, h);
  }

  private animarMovimientoHacia(destino: Prueba, duracionMs: number): Promise<void> {
    return new Promise((resolve) => {
      const origen = this.modeloMarker3D?.getLatLng() ?? this.ubicacionActual;

      if (!origen || !this.map) {
        this.actualizarMarcadorUbicacion(destino.lat, destino.lng);
        resolve();
        return;
      }

      const inicio = performance.now();
      const latInicial = origen.lat;
      const lngInicial = origen.lng;
      const deltaLat = destino.lat - latInicial;
      const deltaLng = destino.lng - lngInicial;
      const heading = this.calcularAnguloMovimiento(latInicial, lngInicial, destino.lat, destino.lng);
      this.ultimoMovimiento = { deltaLat, deltaLng };

      const animar = (ahora: number) => {
        const progreso = Math.min((ahora - inicio) / duracionMs, 1);
        const latActual = latInicial + deltaLat * progreso;
        const lngActual = lngInicial + deltaLng * progreso;

        this.actualizarMarcadorUbicacion(latActual, lngActual, heading);
        this.map?.panTo([latActual, lngActual], { animate: false });

        if (progreso < 1) {
          this.simulationFrameId = requestAnimationFrame(animar);
          return;
        }

        this.simulationFrameId = undefined;
        resolve();
      };

      this.simulationFrameId = requestAnimationFrame(animar);
    });
  }

  private obtenerTamanoPersonajeActual(): number {
    const zoom = this.map?.getZoom() ?? 17;
    // Escala exponencial: +5% por cada nivel de zoom respecto al zoom base.
    const zoomBase = 17;
    const sizeBase = 88;
    const size = Math.round(sizeBase * Math.pow(1.05, zoom - zoomBase));
    return Math.max(44, Math.min(180, size));
  }

  private esModoUsuarioParticular(): boolean {
    if (this.modoIngresoSeleccionado) {
      return this.modoIngresoSeleccionado === 'usuario';
    }
    return this.usuarioActual?.tipo === 'usuario';
  }

  private obtenerTamanoPersonajePrincipal3D(): number {
    const base = this.obtenerTamanoPersonajeActual();
    if (!this.esModoUsuarioParticular()) {
      return base;
    }
    return Math.min(190, Math.round(base * 1.12));
  }

  private aplicarEstiloPersonajePrincipal3D(): void {
    // En modo usuario se inclina ligeramente para distinguir mejor el modelo hombre/mujer.
    if (this.esModoUsuarioParticular()) {
      this.aplicarPoseFijaUsuario();
      return;
    }
    this.threeSceneService.setTilt(0);
  }

  private aplicarPoseFijaUsuario(): void {
    this.threeSceneService.setFixedPose(this.USER_FIXED_YAW_DEG, this.USER_FIXED_TILT_DEG);
  }

  private logPoseUsuarioEnMapa(lat: number, lng: number): void {
    const ahora = Date.now();
    if (ahora - this.ultimoLogPoseUsuarioMs < this.intervaloLogPoseUsuarioMs) {
      return;
    }

    this.ultimoLogPoseUsuarioMs = ahora;
    const orientacion = this.threeSceneService.getOrientationDegrees();

    console.log('[Pose3DUsuarioMapa]', {
      lat: Math.round(lat * 1_000_000) / 1_000_000,
      lng: Math.round(lng * 1_000_000) / 1_000_000,
      yaw: Math.round(orientacion.yaw * 100) / 100,
      tilt: Math.round(orientacion.tilt * 100) / 100,
      modoIngreso: this.modoIngresoSeleccionado,
      tipoUsuario: this.usuarioActual?.tipo,
    });
  }

  private crearIcono3D(size: number): L.DivIcon {
    const canvas = this.threeSceneService.getCanvas();
    return this.crearIcono3DDesdeCanvas(canvas, size);
  }

  private crearIcono3DDesdeCanvas(canvas: HTMLCanvasElement | undefined, size: number): L.DivIcon {
    return L.divIcon({
      html: canvas ?? '',
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      className: 'three-model-marker',
    });
  }

  private actualizarTamanoPersonajesPorZoom(): void {
    const size = this.obtenerTamanoPersonajeActual();
    const sizePrincipal = this.obtenerTamanoPersonajePrincipal3D();

    if (this.threeSceneInitialized) {
      this.threeSceneService.setDisplaySize(sizePrincipal);
      this.aplicarEstiloPersonajePrincipal3D();

      if (this.modeloMarker3D) {
        this.modeloMarker3D.setIcon(this.crearIcono3D(sizePrincipal));
      }
    }

    if (this.deliveryThreeSceneInitialized) {
      this.deliveryThreeSceneService.setDisplaySize(size);
      if (this.deliveryRouteMarker) {
        this.deliveryRouteMarker.setIcon(this.crearIcono3DDesdeCanvas(this.deliveryThreeSceneService.getCanvas(), size));
      }
    }

    for (let i = 0; i < this.botMarkers.length; i++) {
      const botMarker = this.botMarkers[i];
      const botScene = this.botThreeSceneServices[i];
      if (!botMarker || !botScene) {
        continue;
      }
      botScene.setDisplaySize(size);
      botMarker.setIcon(this.crearIcono3DDesdeCanvas(botScene.getCanvas(), size));
    }

    this.aplicarVisibilidadPersonajesPorZoom();
  }

  private aplicarVisibilidadPersonajesPorZoom(): void {
    const zoom = this.map?.getZoom() ?? this.zoomCargaNormal;
    const visiblePrincipal = zoom > 10;
    // Bots y delivery solo visibles al acercar más (zoom mayor a 13).
    const visibleSecundarios = zoom > 13;

    this.aplicarVisibilidadMarker(this.modeloMarker3D, visiblePrincipal);
    this.aplicarVisibilidadMarker(this.deliveryRouteMarker, visibleSecundarios);
    for (const botMarker of this.botMarkers) {
      this.aplicarVisibilidadMarker(botMarker, visibleSecundarios);
    }
  }

  private aplicarVisibilidadMarker(marker: L.Marker | undefined, visible: boolean): void {
    if (!marker) {
      return;
    }

    marker.setOpacity(visible ? 1 : 0);
    const element = marker.getElement();
    if (!element) {
      return;
    }

    element.style.display = visible ? '' : 'none';
    element.style.pointerEvents = visible ? '' : 'none';
  }

  private calcularAnguloMovimiento(latInicial: number, lngInicial: number, latFinal: number, lngFinal: number): number {
    const angulo = (Math.atan2(latFinal - latInicial, lngFinal - lngInicial) * 180) / Math.PI;
    return angulo < 0 ? angulo + 360 : angulo;
  }

}
