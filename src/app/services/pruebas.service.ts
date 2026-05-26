import { Injectable } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { firstValueFrom } from 'rxjs';
import { Prueba } from '../models/prueba.model';

@Injectable({
  providedIn: 'root',
})
export class PruebasService {
  private readonly collectionName = 'pruebas';

  private readonly puntosBase: Array<Pick<Prueba, 'orden' | 'lat' | 'lng'>> = [
    { orden: 1, lat: 5.335331, lng: -72.40755 },
    { orden: 2, lat: 5.333012, lng: -72.406913 },
    { orden: 3, lat: 5.333472, lng: -72.405001 },
    { orden: 4, lat: 5.334324, lng: -72.40525 },
    { orden: 5, lat: 5.334634, lng: -72.404199 },
  ];

  constructor(private readonly firestore: AngularFirestore) {}

  async obtenerRutaPruebas(): Promise<Prueba[]> {
    const collection = this.firestore.collection<Prueba>(this.collectionName, (ref) =>
      ref.orderBy('orden', 'asc')
    );
    const snapshot = await firstValueFrom(collection.get());

    if (!snapshot.empty) {
      return snapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Prueba) }));
    }

    const batch = this.firestore.firestore.batch();

    for (const punto of this.puntosBase) {
      const docRef = this.firestore.collection(this.collectionName).doc(`punto-${punto.orden}`).ref;
      batch.set(docRef, {
        ...punto,
        creadoEn: new Date().toISOString(),
      });
    }

    await batch.commit();

    const seededSnapshot = await firstValueFrom(collection.get());
    return seededSnapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Prueba) }));
  }
}