// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

export const environment = {
  production: false,
  firebase: {
      apiKey: "AIzaSyCRPKwA5orlE4tehDHM-ufdRXcxPBOMcn8",
  authDomain: "mandao-b1bee.firebaseapp.com",
  projectId: "mandao-b1bee",
  storageBucket: "mandao-b1bee.firebasestorage.app",
  messagingSenderId: "266861944302",
  appId: "1:266861944302:web:3c492486debc1a9866c2ff"
  },
  map: {
    provider: 'openstreetmap',
    googleMapsApiKey: '',
  },
};

/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/plugins/zone-error';  // Included with Angular CLI.
