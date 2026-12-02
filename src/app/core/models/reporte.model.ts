// Detalle de una atención dentro del reporte operativo diario (ReporteDiario.FilaAtencion)
export interface FilaAtencionReporte {
  paciente: string;
  dni: string;
  medico: string;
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
}
