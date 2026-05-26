# ThreeSceneService - Documentación Técnica

## 📦 Dependencias Requeridas

### Ya Instaladas (verificar):
```bash
npm list three
npm list @types/three
```

### Si NO están instaladas, ejecutar:
```bash
npm install three@0.183.2 @types/three@0.183.1
```

---

## 🎯 Especificaciones del Servicio

### Características Implementadas

| Feature | Especificación | Estado |
|---------|---|---|
| **GLTFLoader** | Carga asíncrona de .glb | ✓ |
| **AnimationMixer** | Loop infinito de animación principal | ✓ |
| **Fondo Transparente** | alpha: true + setClearColor(0x000000, 0) | ✓ |
| **Iluminación** | AmbientLight (0.8) + DirectionalLight (1.0) | ✓ |
| **Sombras** | PCFShadowShadowMap con configuración 2048x2048 | ✓ |
| **Control Rotación** | updateRotation(degrees) con lerp suave | ✓ |
| **Canvas 96x96** | Tamaño fijo optimizado para marcadores | ✓ |
| **requestAnimationFrame** | Loop continuo con mixer update | ✓ |

---

## 🔧 Métodos Disponibles

### `initialize(): void`
Inicializa la escena Three.js.
```typescript
threeSceneService.initialize();
```

### `loadModel(path: string): Promise<void>`
Carga el modelo .glb de forma asíncrona.
```typescript
await threeSceneService.loadModel('assets/models/milk_delivery.glb');
```

### `updateRotation(degrees: number): void`
Rota el modelo sobre el eje Y (en grados).
```typescript
// Ejemplo: Rota 45 grados
threeSceneService.updateRotation(45);

// Con giroscopio:
threeSceneService.updateRotation(headingFromGyroscope);
```

### `getCanvas(): HTMLCanvasElement | undefined`
Obtiene el canvas para insertarlo en Leaflet.
```typescript
const canvas = threeSceneService.getCanvas();
const icon = L.divIcon({ html: canvas, iconSize: [96, 96] });
```

### `getAnimations(): THREE.AnimationClip[]`
Obtiene lista de animaciones disponibles.
```typescript
const anims = threeSceneService.getAnimations();
console.log(anims.map(a => a.name)); // ['animation_1', 'animation_2', ...]
```

### `switchAnimation(clipIndex: number): void`
Cambia la animación que se reproduce.
```typescript
threeSceneService.switchAnimation(1); // Segunda animación
```

### `dispose(): void`
Limpia todos los recursos GPU. **DEBE llamarse en ngOnDestroy**.
```typescript
ngOnDestroy() {
  this.threeSceneService.dispose();
}
```

---

## 📍 Integración con Leaflet

### Paso 1: Obtener canvas
```typescript
const canvas = this.threeSceneService.getCanvas();
```

### Paso 2: Crear icono Leaflet
```typescript
const markerIcon = L.divIcon({
  html: canvas,                    // Element del canvas
  iconSize: [96, 96],              // Mismo tamaño que el canvas
  iconAnchor: [48, 48],            // Centro del icono
  popupAnchor: [0, -48],           // Popup arriba del icono
  className: 'three-model-marker', // CSS personalizado (opcional)
});
```

### Paso 3: Crear marcador
```typescript
const marker = L.marker([latitude, longitude], {
  icon: markerIcon,
  zIndexOffset: 1000, // Arriba de otros marcadores
}).addTo(this.map);

// Si necesitas actualizar posición posteriormente:
marker.setLatLng([newLat, newLng]);
```

### CSS Opcional (home.page.scss)
```scss
.three-model-marker {
  // Sin estilos por defecto - canvas es transparente
  img {
    display: none; // Ocultar imagen de respaldo
  }
}
```

---

## 🎬 Control de Animación desde Trayecto

### Ejemplo: Calcular heading durante ruta
```typescript
private animarRuta(puntosRuta: L.LatLng[]): void {
  let index = 0;
  
  const paso = setInterval(() => {
    if (index >= puntosRuta.length - 1) {
      clearInterval(paso);
      return;
    }

    const p1 = puntosRuta[index];
    const p2 = puntosRuta[index + 1];

    // Calcular ángulo entre puntos
    const dlat = p2.lat - p1.lat;
    const dlng = p2.lng - p1.lng;
    const headingGrados = Math.atan2(dlat, dlng) * (180 / Math.PI);

    // Actualizar rotación del modelo 3D
    this.threeSceneService.updateRotation(headingGrados);

    // Actualizar posición en mapa
    if (this.marker) {
      this.marker.setLatLng(p1);
    }

    index++;
  }, 100); // Actualizar cada 100ms
}
```

---

## 🔍 Debugging

### Ver animaciones disponibles
```typescript
const animaciones = this.threeSceneService.getAnimations();
animaciones.forEach((anim, i) => {
  console.log(`[${i}] ${anim.name} - ${anim.duration}s`);
});
```

### Ver propiedades del modelo
```typescript
const modelo = this.threeSceneService.getModel();
console.log('Modelo:', modelo);
console.log('Posición:', modelo?.position);
console.log('Rotación:', modelo?.rotation);
```

### Parar / Reanudar animación
```typescript
this.threeSceneService.stopAnimation();  // Pausa
this.threeSceneService.resumeAnimation(); // Reanuda
```

---

## 📱 Optimización Móvil

El servicio incluye:
- ✅ `powerPreference: 'low-power'` en renderer
- ✅ `devicePixelRatio` limitado a 1 (no sobrescalado)
- ✅ Shadow map optimizada (2048x2048)
- ✅ Canvas 96x96 px (bajo overhead)

---

## ⚙️ Arquitectura

```
ThreeSceneService
├── initialize()
│   ├── Crear Canvas (96x96)
│   ├── WebGLRenderer (alpha: true, low-power)
│   ├── Scene
│   ├── Camera (isométrica)
│   └── Iluminación (Ambient + Directional)
│
├── loadModel(path: string)
│   ├── GLTFLoader -> .glb
│   ├── AnimationMixer
│   ├── Reproducir primer clip en loop
│   └── Promise
│
├── updateRotation(degrees)
│   └── Lerp suave sobre eje Y
│
└── dispose()
    ├── Detener animations
    ├── Liberar geometrías
    ├── Liberar materiales
    └── Dispose renderer
```

---

## 📝 Inyección en Componente

```typescript
import { ThreeSceneService } from '../services/three-scene.service';

@Component({
  selector: 'app-home',
  standalone: false,
})
export class HomePage implements AfterViewInit, OnDestroy {
  constructor(
    private threeSceneService: ThreeSceneService,
    // ... otros servicios
  ) {}

  ngAfterViewInit() {
    this.threeSceneService.initialize();
    this.threeSceneService.loadModel('assets/models/milk_delivery.glb')
      .catch(err => console.error(err));
  }

  ngOnDestroy() {
    this.threeSceneService.dispose();
  }
}
```

---

## 🎨 Personalización

### Cambiar iluminación
Editar en `setupLighting()`:
```typescript
// AmbientLight (más claro = mayor valor)
const ambientLight = new THREE.AmbientLight(0xffffff, 1.2);

// DirectionalLight posición y intensidad
const light = new THREE.DirectionalLight(0xffffff, 1.5);
light.position.set(8, 15, 10);
```

### Cambiar velocidad de rotación
```typescript
// En ThreeSceneService:
private rotationLerpSpeed = 0.15; // Más alto = más rápido
```

### Cambiar tamaño de canvas
```typescript
private readonly CANVAS_SIZE = 128; // Cambiar 96 a otro valor
```

---

## 🐛 Solución de Problemas

| Problema | Solución |
|----------|----------|
| Modelo no aparece | Verificar ruta: `assets/models/milk_delivery.glb` existe |
| Canvas negro | Verificar iluminación en `setupLighting()` |
| Animación no funciona | Verificar que `.glb` incluya animaciones (no solo geometría) |
| Se ve pixelado | Aumentar `devicePixelRatio` en renderer |
| Bajo rendimiento | Reducir `shadowMap.mapSize`, aumentar `CANVAS_SIZE` con prudencia |

---

## 📦 Entregables

✅ **Archivo**: `src/app/services/three-scene.service.ts` (238 líneas)
✅ **Documentación**: Este archivo
✅ **Ejemplo Integración**: `INTEGRACION_THREE_SCENE.md`
✅ **Comando npm**: `npm install three@0.183.2 @types/three@0.183.1`
