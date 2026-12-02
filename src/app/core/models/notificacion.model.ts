export type TipoNotificacion =
  | 'CONFIRMACION'
  | 'RECORDATORIO'
  | 'REPROGRAMACION'
  | 'CANCELACION';

export type EstadoEntregaNotificacion =
  | 'REGISTRADA'
  | 'ENVIADA'
  | 'SIN_CORREO'
  | 'ERROR';

// Respuesta de GET /api/notificaciones (pe.saludintegral.clinica.notificaciones.NotificacionResponse)
export interface Notificacion {
  id: number;
  citaId: number;
  paciente: string;
  destinatario: string;
  tipo: TipoNotificacion;
  mensaje: string;
  estadoEntrega: EstadoEntregaNotificacion;
  creadaEn: string;
}

export interface FiltrosNotificacion {
  tipo?: TipoNotificacion | '';
  estadoEntrega?: EstadoEntregaNotificacion | '';
  citaId?: number | null;
}

export const ETIQUETAS_TIPO_NOTIFICACION: Record<TipoNotificacion, string> = {
  CONFIRMACION: 'Confirmación',
  RECORDATORIO: 'Recordatorio',
  REPROGRAMACION: 'Reprogramación',
  CANCELACION: 'Cancelación',
};

export const ETIQUETAS_ESTADO_NOTIFICACION: Record<EstadoEntregaNotificacion, string> = {
  REGISTRADA: 'Registrada',
  ENVIADA: 'Enviada',
  SIN_CORREO: 'Sin correo',
  ERROR: 'Error de envío',
};
