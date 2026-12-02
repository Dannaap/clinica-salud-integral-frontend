import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, finalize } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { CitaService } from '../../../core/services/cita.service';
import { MedicoService } from '../../../core/services/medico.service';
import { NotificacionService } from '../../../core/services/notificacion.service';
import { TurnoService } from '../../../core/services/turno.service';
import { ToastService } from '../../../core/services/toast.service';
import { PacienteService } from '../../pacientes/paciente.service';
import { Paciente } from '../../pacientes/paciente.model';
import { Cita, ETIQUETAS_ESTADO_CITA, EstadoCita } from '../../../core/models/cita.model';
import { Medico } from '../../../core/models/medico.model';
import { Turno } from '../../../core/models/turno.model';
import { formatearFecha, hoyIso } from '../../../core/utils/fechas';
import { obtenerMensajeError } from '../../../core/utils/http-error';

export type PestanaTiempo = 'hoy' | 'proximas' | 'todas';

// Código CIE-10 que valida el backend: letra + 2 dígitos y subcategoría opcional (p. ej. K29.7)
const PATRON_CIE10 = /^[A-Za-z][0-9]{2}(\.[A-Za-z0-9]{1,4})?$/;
const ESTADOS_VALIDOS: ReadonlySet<string> = new Set([
  'TODOS',
  'RESERVADA',
  'ATENDIDA',
  'CANCELADA',
  'AUSENTE',
]);

@Component({
  selector: 'app-medico-citas',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterModule],
  templateUrl: './medico-citas.html',
  styleUrl: './medico-citas.scss',
  host: {
    '(document:keydown.escape)': 'cerrarModales()',
  },
})
export class MedicoCitasComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly citaService = inject(CitaService);
  private readonly turnoService = inject(TurnoService);
  private readonly pacienteService = inject(PacienteService);
  private readonly medicoService = inject(MedicoService);
  private readonly notificacionService = inject(NotificacionService, { optional: true });
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly usuario = this.authService.usuarioActual;
  readonly cargando = this.citaService.cargando;
  readonly cargandoPacientes = this.pacienteService.cargando;
  readonly cargandoMedicos = this.medicoService.cargando;

  // Permisos según el rol (los mismos que aplica el backend)
  readonly puedeAtender = computed(() => !!this.usuario()?.esMedico || !!this.usuario()?.esAdmin);
  readonly puedeGestionar = computed(
    () => !!this.usuario()?.esAdmin || !!this.usuario()?.esRecepcion
  );

  readonly fechaHoy = hoyIso();

  pestanaActiva = signal<PestanaTiempo>('hoy');
  estadoFiltro = signal<EstadoCita | 'TODOS'>('TODOS');
  busqueda = signal<string>('');

  citaSeleccionada = signal<Cita | null>(null);
  get cita(): Cita | null {
    return this.citaSeleccionada();
  }
  modalDetalleAbierto = signal<boolean>(false);
  modalAccionAbierto = signal<boolean>(false);
  accionTipo = signal<'atender' | 'cancelar' | 'reprogramar'>('atender');
  procesando = signal<boolean>(false);

  // Formulario de atención
  motivoConsulta = signal<string>('');
  diagnostico = signal<string>('');
  codigoCie10 = signal<string>('');
  notasAtencion = signal<string>('');

  // Reprogramación: turnos libres del mismo médico
  turnosDisponibles = signal<Turno[]>([]);
  cargandoTurnos = signal<boolean>(false);
  turnoSeleccionadoId = signal<number | null>(null);

  // Modal reactivo de reserva de nueva cita (RF-04)
  readonly modalReservaAbierto = signal<boolean>(false);
  readonly reservando = signal<boolean>(false);
  readonly errorReserva = signal<string | null>(null);
  readonly busquedaPaciente = signal<string>('');
  readonly especialidadReservaId = signal<number | null>(null);
  readonly turnosReserva = signal<Turno[]>([]);
  readonly cargandoTurnosReserva = signal<boolean>(false);
  private readonly medicoPreseleccionadoPendiente = signal<number | null>(null);

  readonly formReserva = this.fb.group({
    pacienteId: [null as number | null, [Validators.required]],
    especialidadId: [null as number | null],
    medicoId: [null as number | null, [Validators.required]],
    turnoId: [null as number | null, [Validators.required]],
    motivo: ['', [Validators.maxLength(500)]],
  });

  readonly pacientesFiltrados = computed<Paciente[]>(() => {
    const termino = this.busquedaPaciente().trim().toLowerCase();
    const lista = [...this.pacienteService.pacientes()].sort((a, b) =>
      `${a.apellidos} ${a.nombres}`.localeCompare(`${b.apellidos} ${b.nombres}`)
    );
    if (!termino) return lista;

    return lista.filter(
      (p) =>
        p.dni.toLowerCase().includes(termino) ||
        `${p.nombres} ${p.apellidos}`.toLowerCase().includes(termino)
    );
  });

  readonly especialidadesDisponibles = computed<Array<{ id: number; nombre: string }>>(() => {
    const mapa = new Map<number, string>();
    for (const medico of this.medicoService.medicosActivos()) {
      mapa.set(medico.especialidadId, medico.especialidad);
    }
    return [...mapa.entries()]
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  });

  readonly medicosFiltradosReserva = computed<Medico[]>(() =>
    [...this.medicoService.filtrarPorEspecialidad(this.especialidadReservaId())].sort((a, b) =>
      `${a.apellidos} ${a.nombres}`.localeCompare(`${b.apellidos} ${b.nombres}`)
    )
  );

  // El backend ya entrega solo las citas del médico cuando el rol es MEDICO
  kpis = computed(() => this.citaService.obtenerResumenDelDia(this.fechaHoy));

  citasFiltradas = computed(() => {
    const pestana = this.pestanaActiva();
    const estado = this.estadoFiltro();
    const query = this.busqueda().trim().toLowerCase();

    return this.citaService.citas().filter((c) => {
      if (pestana === 'hoy' && c.fecha !== this.fechaHoy) return false;
      if (pestana === 'proximas' && c.fecha <= this.fechaHoy) return false;
      if (estado !== 'TODOS' && c.estado !== estado) return false;

      if (query) {
        const matchNombre = c.pacienteNombre.toLowerCase().includes(query);
        const matchDni = c.pacienteDni.includes(query);
        const matchMedico = c.medicoNombre.toLowerCase().includes(query);
        const matchMotivo = c.motivo?.toLowerCase().includes(query) ?? false;
        if (!matchNombre && !matchDni && !matchMedico && !matchMotivo) return false;
      }

      return true;
    });
  });

  // El formulario activo está completo y puede enviarse
  accionValida = computed(() => {
    switch (this.accionTipo()) {
      case 'atender':
        return (
          !!this.motivoConsulta().trim() &&
          !!this.diagnostico().trim() &&
          PATRON_CIE10.test(this.codigoCie10().trim())
        );
      case 'reprogramar':
        return this.turnoSeleccionadoId() !== null;
      default:
        return true;
    }
  });

  constructor() {
    // Completa la preselección de especialidad y médico si llegó ?medicoId antes de cargar /medicos
    effect(() => {
      const medicoIdPendiente = this.medicoPreseleccionadoPendiente();
      const medicos = this.medicoService.medicosActivos();
      if (medicoIdPendiente === null || medicos.length === 0) return;

      const medico = medicos.find((m) => m.id === medicoIdPendiente);
      if (medico) {
        this.especialidadReservaId.set(medico.especialidadId);
        this.formReserva.patchValue(
          { especialidadId: medico.especialidadId, medicoId: medico.id },
          { emitEvent: false }
        );
      }
      this.medicoPreseleccionadoPendiente.set(null);
    });
  }

  ngOnInit(): void {
    this.citaService.cargar();
    if (this.puedeGestionar()) {
      this.pacienteService.cargar();
      this.medicoService.cargar();
    }

    this.formReserva.controls.especialidadId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((especialidadId) => this.onEspecialidadReservaChange(especialidadId));

    this.formReserva.controls.medicoId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((medicoId) => this.onMedicoReservaChange(medicoId));

    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const pestana = params.get('pestana');
        const estado = params.get('estado');
        const nueva = params.get('nueva');
        const medicoIdParam = params.get('medicoId');

        let consumioParams = false;

        if (pestana === 'hoy' || pestana === 'proximas' || pestana === 'todas') {
          this.pestanaActiva.set(pestana);
          consumioParams = true;
        }
        if (estado && ESTADOS_VALIDOS.has(estado)) {
          this.estadoFiltro.set(estado as EstadoCita | 'TODOS');
          consumioParams = true;
        }
        if (nueva === 'true' && this.puedeGestionar()) {
          const medicoId = medicoIdParam ? Number(medicoIdParam) : null;
          this.abrirNuevaCita(
            medicoId !== null && Number.isInteger(medicoId) && medicoId > 0 ? medicoId : null
          );
          consumioParams = true;
        }

        if (consumioParams) {
          this.router.navigate([], {
            relativeTo: this.route,
            queryParams: {},
            replaceUrl: true,
          });
        }
      });
  }

  cambiarPestana(pestana: PestanaTiempo): void {
    this.pestanaActiva.set(pestana);
  }

  setEstadoFiltro(estado: EstadoCita | 'TODOS'): void {
    this.estadoFiltro.set(estado);
  }

  onBuscar(valor: string): void {
    this.busqueda.set(valor);
  }

  // ─── Reserva de nueva cita (RF-04) ────────────────────────

  abrirNuevaCita(medicoIdPreseleccionado: number | null = null): void {
    if (!this.puedeGestionar()) return;

    if (this.pacienteService.pacientes().length === 0 && !this.cargandoPacientes()) {
      this.pacienteService.cargar();
    }
    if (this.medicoService.medicos().length === 0 && !this.cargandoMedicos()) {
      this.medicoService.cargar();
    }

    this.errorReserva.set(null);
    this.busquedaPaciente.set('');
    this.turnosReserva.set([]);

    const medicoEncontrado =
      medicoIdPreseleccionado !== null
        ? this.medicoService.medicosActivos().find((m) => m.id === medicoIdPreseleccionado) ?? null
        : null;

    const especialidadId = medicoEncontrado?.especialidadId ?? null;
    this.especialidadReservaId.set(especialidadId);

    this.formReserva.reset(
      {
        pacienteId: null,
        especialidadId,
        medicoId: medicoIdPreseleccionado,
        turnoId: null,
        motivo: '',
      },
      { emitEvent: false }
    );

    this.modalReservaAbierto.set(true);

    if (medicoIdPreseleccionado !== null) {
      if (!medicoEncontrado) {
        this.medicoPreseleccionadoPendiente.set(medicoIdPreseleccionado);
      }
      this.cargarTurnosReserva(medicoIdPreseleccionado);
    }
  }

  onBuscarPacienteReserva(valor: string): void {
    this.busquedaPaciente.set(valor);
    const limpio = valor.trim();
    if (/^\d{8}$/.test(limpio)) {
      const exacto = this.pacienteService.pacientes().find((p) => p.dni === limpio);
      if (exacto) {
        this.formReserva.controls.pacienteId.setValue(exacto.id);
        this.formReserva.controls.pacienteId.markAsTouched();
      }
    }
  }

  onEspecialidadReservaChange(especialidadId: number | null): void {
    this.especialidadReservaId.set(especialidadId);
    this.formReserva.patchValue({ medicoId: null, turnoId: null }, { emitEvent: false });
    this.turnosReserva.set([]);
    this.errorReserva.set(null);
  }

  onMedicoReservaChange(medicoId: number | null): void {
    this.formReserva.controls.turnoId.setValue(null, { emitEvent: false });
    this.turnosReserva.set([]);
    this.errorReserva.set(null);
    if (medicoId !== null) {
      this.cargarTurnosReserva(medicoId);
    }
  }

  cargarTurnosReserva(medicoId: number): void {
    this.cargandoTurnosReserva.set(true);
    this.turnoService
      .listarDisponibles(medicoId)
      .pipe(finalize(() => this.cargandoTurnosReserva.set(false)))
      .subscribe({
        next: (turnos) => this.turnosReserva.set(turnos),
        error: (error) => {
          this.turnosReserva.set([]);
          this.errorReserva.set(obtenerMensajeError(error));
        },
      });
  }

  recargarTurnosReserva(): void {
    const medicoId = this.formReserva.controls.medicoId.value;
    if (medicoId === null || this.cargandoTurnosReserva()) return;
    this.formReserva.controls.turnoId.setValue(null);
    this.cargarTurnosReserva(medicoId);
  }

  tieneErrorReserva(control: keyof typeof this.formReserva.controls): boolean {
    const campo = this.formReserva.controls[control];
    return campo.invalid && campo.touched;
  }

  confirmarReserva(): void {
    if (this.reservando()) return;
    if (this.formReserva.invalid) {
      this.formReserva.markAllAsTouched();
      return;
    }

    const { pacienteId, medicoId, turnoId, motivo } = this.formReserva.getRawValue();
    if (pacienteId === null || turnoId === null) return;

    this.errorReserva.set(null);
    this.reservando.set(true);

    this.citaService
      .reservar({
        pacienteId,
        turnoId,
        motivo: motivo?.trim() || undefined,
      })
      .pipe(finalize(() => this.reservando.set(false)))
      .subscribe({
        next: (citaCreada) => {
          this.toast.exito(
            `Cita reservada para ${citaCreada.pacienteNombre} el ${this.fecha(citaCreada.fecha)} a las ${citaCreada.hora}.`
          );
          this.pestanaActiva.set(citaCreada.fecha === this.fechaHoy ? 'hoy' : 'proximas');
          this.estadoFiltro.set('TODOS');
          this.modalReservaAbierto.set(false);
          this.notificacionService?.cargarResumenHeader();
        },
        error: (error) => {
          this.errorReserva.set(obtenerMensajeError(error));
          // Refresca los turnos en tiempo real ante posible conflicto de concurrencia (409)
          if (medicoId !== null) {
            this.formReserva.controls.turnoId.setValue(null);
            this.cargarTurnosReserva(medicoId);
          }
        },
      });
  }

  // ─── Detalle, atención, reprogramación y cancelación ──────

  abrirDetalle(cita: Cita): void {
    this.citaSeleccionada.set(cita);
    this.modalDetalleAbierto.set(true);
  }

  iniciarConsulta(cita: Cita): void {
    this.citaSeleccionada.set(cita);
    this.accionTipo.set('atender');
    this.motivoConsulta.set(cita.motivo ?? '');
    this.diagnostico.set('');
    this.codigoCie10.set('');
    this.notasAtencion.set('');
    this.modalAccionAbierto.set(true);
  }

  abrirReprogramar(cita: Cita): void {
    this.citaSeleccionada.set(cita);
    this.accionTipo.set('reprogramar');
    this.turnoSeleccionadoId.set(null);
    this.turnosDisponibles.set([]);
    this.modalAccionAbierto.set(true);

    this.cargandoTurnos.set(true);
    this.turnoService
      .listarDisponibles(cita.medicoId)
      .pipe(finalize(() => this.cargandoTurnos.set(false)))
      .subscribe({
        next: (turnos) => this.turnosDisponibles.set(turnos),
        error: () => {},
      });
  }

  abrirCancelar(cita: Cita): void {
    this.citaSeleccionada.set(cita);
    this.accionTipo.set('cancelar');
    this.modalAccionAbierto.set(true);
  }

  cerrarModales(): void {
    if (this.procesando() || this.reservando()) return;
    this.modalDetalleAbierto.set(false);
    this.modalAccionAbierto.set(false);
    this.modalReservaAbierto.set(false);
    this.errorReserva.set(null);
    this.citaSeleccionada.set(null);
  }

  ejecutarAccion(): void {
    const cita = this.citaSeleccionada();
    if (!cita || !this.accionValida() || this.procesando()) return;

    let peticion: Observable<unknown>;
    let mensajeExito: string;
    const actualizaNotificaciones = this.accionTipo() !== 'atender';

    if (this.accionTipo() === 'atender') {
      peticion = this.citaService.registrarAtencion({
        citaId: cita.id,
        motivoConsulta: this.motivoConsulta().trim(),
        diagnostico: this.diagnostico().trim(),
        codigoCie10: this.codigoCie10().trim().toUpperCase(),
        notas: this.notasAtencion().trim() || undefined,
      });
      mensajeExito = `La consulta con ${cita.pacienteNombre} fue registrada como atendida.`;
    } else if (this.accionTipo() === 'reprogramar') {
      const turno = this.turnosDisponibles().find((t) => t.id === this.turnoSeleccionadoId())!;
      peticion = this.citaService.reprogramar(cita.id, turno.id);
      mensajeExito = `Cita reprogramada con éxito para el ${this.fecha(turno.fecha)} a las ${turno.horaInicio}.`;
    } else {
      peticion = this.citaService.cancelar(cita.id);
      mensajeExito = `La cita con ${cita.pacienteNombre} ha sido cancelada.`;
    }

    this.procesando.set(true);
    peticion.pipe(finalize(() => this.procesando.set(false))).subscribe({
      next: () => {
        this.toast.exito(mensajeExito);
        if (actualizaNotificaciones && this.puedeGestionar()) {
          this.notificacionService?.cargarResumenHeader();
        }
        this.procesando.set(false);
        this.cerrarModales();
      },
      // El mensaje de error lo muestra el interceptor global
      error: () => {},
    });
  }

  fecha(fechaIso: string): string {
    return formatearFecha(fechaIso);
  }

  getEstadoLabel(estado: EstadoCita): string {
    return ETIQUETAS_ESTADO_CITA[estado] ?? estado;
  }

  getEstadoClass(estado: EstadoCita): string {
    switch (estado) {
      case 'RESERVADA': return 'badge-pendiente';
      case 'ATENDIDA': return 'badge-atendida';
      case 'CANCELADA': return 'badge-cancelada';
      case 'AUSENTE': return 'badge-ausente';
      default: return '';
    }
  }
}
