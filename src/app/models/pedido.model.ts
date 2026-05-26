export type PedidoEstado =
  | 'pendiente'
  | 'esperando_domi'
  | 'aceptado'
  | 'en_recogida'
  | 'en_curso'
  | 'en_entrega'
  | 'entregado'
  | 'finalizado'
  | 'cancelado'
  | 'rechazado';

export type ActorCambioEstado = 'cliente' | 'repartidor' | 'admin' | 'sistema';

export interface PedidoEstadoEvento {
  estado: PedidoEstado;
  fecha: string;
  actor: ActorCambioEstado;
  nota?: string;
}

export interface Pedido {
  id?: string;
  clienteUid?: string;
  repartidorUid?: string | null;
  cliente: string;
  direccion: string;
  descripcion?: string;
  detalle: string;
  metodoPago?: 'efectivo' | 'transferencia';
  lugarPago?: 'recogida' | 'entrega' | 'anticipado';
  lat: number;
  lng: number;
  estado: PedidoEstado;
  historialEstados?: PedidoEstadoEvento[];
  creadoEn: string;
  actualizadoEn?: string;
}
