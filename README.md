# Mandao (Ionic + Angular 16 + Firebase + Mapa)

Proyecto base para app de domicilios/pedidos con:

- Ionic 7 + Angular 16
- Firebase (AngularFire 7)
- Mapa con Leaflet + OpenStreetMap
- Capacitor para Android e iOS
- Geolocalizacion con plugin nativo

## Stack principal

- @angular/core 16.2.12
- @ionic/angular 7.8.6
- @angular/fire 7.6.1
- firebase 9.23.0
- @capacitor/core 6.2.1

## Configurar Firebase

Edita:

- src/environments/environment.ts
- src/environments/environment.prod.ts

Reemplaza los valores:

- REEMPLAZA_API_KEY
- REEMPLAZA_AUTH_DOMAIN
- REEMPLAZA_PROJECT_ID
- REEMPLAZA_STORAGE_BUCKET
- REEMPLAZA_MESSAGING_SENDER_ID
- REEMPLAZA_APP_ID

## Ejecutar en web

```bash
npm run ionic:serve
```

## Build de produccion y sync nativo

```bash
npm run mobile:build
npm run cap:sync
```

## Android

```bash
npm run android
```

Para abrir Android Studio manualmente:

```bash
npx cap open android
```

## iOS

```bash
npm run ios
```

En Windows, normalmente usaras solo sync y luego abriras iOS en un Mac para compilar/publicar.

Para abrir Xcode (en macOS):

```bash
npx cap open ios
```

## Funcionalidad incluida

- Pantalla principal con formulario para crear pedidos.
- Cada pedido se guarda en Firebase (coleccion `pedidos`).
- El mapa muestra pedidos activos con marcadores.
- Boton para centrar en la ubicacion actual del dispositivo.

## Notas

- El mapa usa OpenStreetMap (sin API key).
- Si luego quieres Google Maps, ya esta instalado el plugin `@capacitor/google-maps`.
