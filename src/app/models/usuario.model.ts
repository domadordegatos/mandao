export interface Usuario {
  uid: string;
  correo: string;
  nombre?: string;
  sexo?: 'hombre' | 'mujer';
  telefono?: string;
  placa?: string;
  documento?: string;
  fotoPerfil?: string | null;
  tipo: 'repartidor' | 'admin' | 'usuario';
  perfilCompleto?: boolean;
  estado: 'activo' | 'pendiente' | 'rechazado' | 'bloqueado';
  creadoEn: Date;
  actualizadoEn: Date;
}

export interface Repartidor extends Usuario {
  tipo: 'repartidor';
  calificacion?: number;
  entregas?: number;
  razonRechazo?: string;
  conocimientosGPS?: boolean;
  experienciaDelivery?: string;
}
