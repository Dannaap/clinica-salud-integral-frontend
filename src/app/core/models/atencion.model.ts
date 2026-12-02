// Atención médica tal como la expone el backend (pe.saludintegral.clinica.atenciones.AtencionResponse)
export interface Atencion {
  id: number;
  citaId: number;
  pacienteId: number;
  paciente: string;
  dniPaciente: string;
  medicoId: number;
  medico: string;
  especialidad: string;
  motivoConsulta: string;
  diagnostico: string;
  codigoCie10: string;
  notas: string | null;
  creadaEn: string;
}

// Receta digital asociada a una atención (pe.saludintegral.clinica.atenciones.RecetaResponse)
export interface Receta {
  id: number;
  atencionId: number;
  medicamento: string;
  dosis: string;
  indicaciones: string;
  duracion: string | null;
}

// Cuerpo de POST /api/atenciones/{atencionId}/recetas
export interface CrearRecetaRequest {
  medicamento: string;
  dosis: string;
  indicaciones: string;
  duracion?: string;
}
