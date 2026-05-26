import { Injectable } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { firstValueFrom } from 'rxjs';

export type BotWaypoint = {
  lat: number;
  lng: number;
};

export type BotRoute = {
  id: string;
  orden: number;
  nombre: string;
  puntos: BotWaypoint[];
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
};

type BotRouteDoc = Omit<BotRoute, 'id'>;

@Injectable({
  providedIn: 'root',
})
export class BotsService {
  private readonly collectionName = 'bots_rutas';

  private readonly rutasBase: Array<Pick<BotRouteDoc, 'orden' | 'nombre' | 'puntos' | 'activo'>> = [
    {
      orden: 1,
      nombre: 'Ruta 1',
      activo: true,
      puntos: [
        { lat: 5.333039, lng: -72.402658 },
        { lat: 5.327439, lng: -72.401265 },
        { lat: 5.329252, lng: -72.394596 },
        { lat: 5.333119, lng: -72.394891 },
        { lat: 5.335066, lng: -72.395346 },
      ],
    },
    {
      orden: 2,
      nombre: 'Ruta 2',
      activo: true,
      puntos: [
        { lat: 5.348345, lng: -72.397141 },
        { lat: 5.345865, lng: -72.401613 },
        { lat: 5.343545, lng: -72.400408 },
        { lat: 5.344799, lng: -72.397891 },
        { lat: 5.342399, lng: -72.396525 },
        { lat: 5.343492, lng: -72.394543 },
      ],
    },
    {
      orden: 3,
      nombre: 'Ruta 3',
      activo: true,
      puntos: [
        { lat: 5.340239, lng: -72.385785 },
        { lat: 5.335546, lng: -72.382919 },
        { lat: 5.334734, lng: -72.384319 },
        { lat: 5.337834, lng: -72.386057 },
        { lat: 5.33579, lng: -72.390186 },
        { lat: 5.337318, lng: -72.390998 },
      ],
    },
    {
      orden: 4,
      nombre: 'Ruta 4',
      activo: true,
      puntos: [
        { lat: 5.34244, lng: -72.387117 },
        { lat: 5.337587, lng: -72.396165 },
        { lat: 5.341653, lng: -72.398195 },
        { lat: 5.34354, lng: -72.394472 },
        { lat: 5.341272, lng: -72.393119 },
        { lat: 5.344102, lng: -72.388381 },
      ],
    },
  ];

  constructor(private readonly firestore: AngularFirestore) {}

  async obtenerRutasBots(): Promise<BotRoute[]> {
    const collection = this.firestore.collection<BotRouteDoc>(this.collectionName, (ref) =>
      ref.orderBy('orden', 'asc')
    );
    const snapshot = await firstValueFrom(collection.get());

    if (!snapshot.empty) {
      return snapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as BotRouteDoc) }));
    }

    const ahora = new Date().toISOString();
    const batch = this.firestore.firestore.batch();

    for (const ruta of this.rutasBase) {
      const id = `ruta-${ruta.orden}`;
      const docRef = this.firestore.collection(this.collectionName).doc(id).ref;
      batch.set(docRef, {
        ...ruta,
        creadoEn: ahora,
        actualizadoEn: ahora,
      });
    }

    await batch.commit();

    const seededSnapshot = await firstValueFrom(collection.get());
    return seededSnapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as BotRouteDoc) }));
  }
}
