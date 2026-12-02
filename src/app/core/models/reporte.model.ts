import { EstadoCita } from './cita.model';

// Detalle de una atención clínica (ReporteDiario.FilaAtencion)
export interface FilaAtencionReporte {
  paciente: string;
  dni: string;
  medico: string;
  diagnostico: string;
  codigoCie10: string;
  recetaResumen: string;
}

// Detalle operativo completo de una cita del día (ReporteDiario.FilaCita)
export interface FilaCitaReporte {
  citaId: number;
  hora: string;
  paciente: string;
  dni: string;
  medico: string;
  especialidad: string;
  estado: EstadoCita;
  motivo: string;
  diagnostico: string;
  codigoCie10: string;
  recetaResumen: string;
}

// Respuesta de GET /api/reportes/diario/{fecha} (pe.saludintegral.clinica.reportes.ReporteDiario)
export interface ReporteDiario {
  fecha: string;
  totalCitas: number;
  atendidas: number;
  ausentes: number;
  canceladas: number;
  porcentajeAusentismo: number;
  atenciones: FilaAtencionReporte[];
  citas: FilaCitaReporte[];
}
