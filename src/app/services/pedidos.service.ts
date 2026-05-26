import { Injectable } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { map, Observable } from 'rxjs';
import { Pedido } from '../models/pedido.model';

type PedidoNuevoInput = Omit<Pedido, 'id' | 'estado' | 'creadoEn' | 'actualizadoEn' | 'historialEstados'>;

@Injectable({
  providedIn: 'root',
})
export class PedidosService {
  private readonly collectionName = 'pedidos';

  constructor(private readonly firestore: AngularFirestore) {}

  obtenerPedidos(): Observable<Pedido[]> {
    return this.firestore
      .collection<Pedido>(this.collectionName, (ref) => ref.orderBy('creadoEn', 'desc'))
      .valueChanges({ idField: 'id' })
      .pipe(map((pedidos) => pedidos ?? []));
  }

  async crearPedido(pedido: PedidoNuevoInput): Promise<void> {
    const ahora = new Date().toISOString();

    await this.firestore.collection(this.collectionName).add({
      ...pedido,
      estado: 'pendiente',
      creadoEn: ahora,
      actualizadoEn: ahora,
      historialEstados: [
        {
          estado: 'pendiente',
          fecha: ahora,
          actor: 'cliente',
          nota: 'Pedido creado por el cliente',
        },
      ],
    });
  }
}
