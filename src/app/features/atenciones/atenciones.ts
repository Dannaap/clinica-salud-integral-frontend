import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import {
  LucideAngularModule,
  Stethoscope,
  Users,
  CalendarClock,
  RefreshCw,
  Search,
  X,
  Eye,
  Plus,
  Pill,
  AlertCircle,
} from 'lucide-angular';
import { AtencionService } from '../../core/services/atencion.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { Atencion, Receta } from '../../core/models/atencion.model';
import { formatearFecha, parteFecha, parteHora } from '../../core/utils/fechas';
import { obtenerMensajeError } from '../../core/utils/http-error';

function sinSoloEspacios(control: AbstractControl): ValidationErrors | null {
  const valor = control.value;
  if (typeof valor === 'string' && valor.length > 0 && valor.trim().length === 0) {
    return { soloEspacios: true };
  }
  return null;
}

@Component({
  selector: 'app-atenciones',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, LucideAngularModule],
  templateUrl: './atenciones.html',
  styleUrl: './atenciones.scss',
  host: {
    '(document:keydown.escape)': 'cerrarDetalle()',
  },
})
export class AtencionesComponent implements OnInit {
  private readonly atencionService = inject(AtencionService);
  private readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly inputBusquedaRef = viewChild<ElementRef<HTMLInputElement>>('inputBusqueda');

  // Iconos Lucide
  readonly iconStethoscope = Stethoscope;
  readonly iconUsers = Users;
  readonly iconClock = CalendarClock;
  readonly iconRefresh = RefreshCw;
  readonly iconSearch = Search;
  readonly iconX = X;
  readonly iconEye = Eye;
  readonly iconPlus = Plus;
  readonly iconPill = Pill;
  readonly iconAlert = AlertCircle;

  readonly usuario = this.authService.usuarioActual;
  readonly atenciones = this.atencionService.atenciones;
  readonly cargando = this.atencionService.cargando;

  // Filtros y carga
  readonly busqueda = signal<string>('');
  readonly pacienteFiltradoId = signal<number | null>(null);
  readonly errorCarga = signal<string | null>(null);

  // Modal de detalle y recetas
  readonly atencionSeleccionada = signal<Atencion | null>(null);
  readonly recetas = signal<Receta[]>([]);
  readonly cargandoRecetas = signal<boolean>(false);
  readonly errorRecetas = signal<string | null>(null);
  readonly mostrarFormReceta = signal<boolean>(false);
  readonly guardandoReceta = signal<boolean>(false);
  readonly errorGuardarReceta = signal<string | null>(null);

  readonly formReceta = this.fb.nonNullable.group({
    medicamento: ['', [Validators.required, sinSoloEspacios, Validators.maxLength(200)]],
    dosis: ['', [Validators.required, sinSoloEspacios, Validators.maxLength(200)]],
    indicaciones: ['', [Validators.required, sinSoloEspacios, Validators.maxLength(500)]],
    duracion: ['', [Validators.maxLength(100)]],
  });

  readonly atencionesFiltradas = computed<Atencion[]>(() => {
    const termino = this.busqueda().trim().toLowerCase();
    const lista = this.atenciones();
    if (!termino) return lista;

    return lista.filter(
      (a) =>
        a.paciente.toLowerCase().includes(termino) ||
        a.dniPaciente.toLowerCase().includes(termino) ||
        a.medico.toLowerCase().includes(termino) ||
        a.especialidad.toLowerCase().includes(termino) ||
        a.diagnostico.toLowerCase().includes(termino) ||
        a.codigoCie10.toLowerCase().includes(termino) ||
        a.motivoConsulta.toLowerCase().includes(termino)
    );
  });

  readonly stats = computed(() => {
    const lista = this.atencionesFiltradas();
    const pacientesUnicos = new Set(lista.map((a) => a.pacienteId)).size;
    const ultima = lista[0]?.creadaEn ? this.formatearFechaHora(lista[0].creadaEn) : '—';
    return {
      total: lista.length,
      pacientesUnicos,
      ultima,
    };
  });

  ngOnInit(): void {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const buscar = params.get('buscar');
        const enfocar = params.get('enfocarBusqueda') === 'true';
        const pacienteIdParam = params.get('pacienteId');
        const pacienteId =
          pacienteIdParam && Number.isInteger(Number(pacienteIdParam)) && Number(pacienteIdParam) > 0
            ? Number(pacienteIdParam)
            : null;

        if (buscar !== null) {
          this.busqueda.set(buscar);
        }
        this.pacienteFiltradoId.set(pacienteId);
        this.cargarAtenciones();

        if (enfocar) {
          setTimeout(() => this.inputBusquedaRef()?.nativeElement.focus(), 50);
        }

        if (buscar !== null || enfocar || pacienteId !== null) {
          this.router.navigate([], {
            relativeTo: this.route,
            queryParams: {},
            replaceUrl: true,
          });
        }
      });
  }

  cargarAtenciones(mostrarAvisoExito = false): void {
    const pacienteId = this.pacienteFiltradoId();
    this.errorCarga.set(null);

    const peticion =
      pacienteId !== null
        ? this.atencionService.listarPorPaciente(pacienteId)
        : this.atencionService.listar();

    peticion.subscribe({
      next: () => {
        if (mostrarAvisoExito) {
          this.toast.exito('Listado de atenciones actualizado.');
        }
      },
      error: (error) => {
        this.errorCarga.set(obtenerMensajeError(error));
      },
    });
  }

  onBusquedaInput(event: Event): void {
    this.busqueda.set((event.target as HTMLInputElement).value);
  }

  limpiarFiltros(): void {
    const teniaPaciente = this.pacienteFiltradoId() !== null;
    this.busqueda.set('');
    this.pacienteFiltradoId.set(null);
    if (teniaPaciente) {
      this.cargarAtenciones();
    }
  }

  // ─── Detalle de atención y recetas ────────────────────────

  abrirDetalle(atencion: Atencion): void {
    this.atencionSeleccionada.set(atencion);
    this.recetas.set([]);
    this.errorRecetas.set(null);
    this.mostrarFormReceta.set(false);
    this.errorGuardarReceta.set(null);
    this.formReceta.reset({ medicamento: '', dosis: '', indicaciones: '', duracion: '' });
    this.cargarRecetas(atencion.id);
  }

  cerrarDetalle(): void {
    if (this.guardandoReceta()) return;
    this.atencionSeleccionada.set(null);
    this.mostrarFormReceta.set(false);
    this.errorGuardarReceta.set(null);
  }

  cargarRecetas(atencionId: number): void {
    this.cargandoRecetas.set(true);
    this.errorRecetas.set(null);

    this.atencionService
      .listarRecetas(atencionId)
      .pipe(finalize(() => this.cargandoRecetas.set(false)))
      .subscribe({
        next: (lista) => this.recetas.set(lista),
        error: (error) => {
          this.errorRecetas.set(obtenerMensajeError(error));
        },
      });
  }

  toggleFormReceta(): void {
    const abrir = !this.mostrarFormReceta();
    this.mostrarFormReceta.set(abrir);
    this.errorGuardarReceta.set(null);
    if (abrir) {
      this.formReceta.reset({ medicamento: '', dosis: '', indicaciones: '', duracion: '' });
    }
  }

  tieneErrorReceta(control: keyof typeof this.formReceta.controls): boolean {
    const campo = this.formReceta.controls[control];
    return campo.invalid && campo.touched;
  }

  guardarReceta(): void {
    const atencion = this.atencionSeleccionada();
    if (!atencion || this.guardandoReceta()) return;

    if (this.formReceta.invalid) {
      this.formReceta.markAllAsTouched();
      return;
    }

    const raw = this.formReceta.getRawValue();
    this.errorGuardarReceta.set(null);
    this.guardandoReceta.set(true);

    this.atencionService
      .crearReceta(atencion.id, {
        medicamento: raw.medicamento.trim(),
        dosis: raw.dosis.trim(),
        indicaciones: raw.indicaciones.trim(),
        duracion: raw.duracion.trim() || undefined,
      })
      .pipe(finalize(() => this.guardandoReceta.set(false)))
      .subscribe({
        next: (nueva) => {
          this.recetas.update((prev) => [...prev, nueva]);
          this.formReceta.reset({ medicamento: '', dosis: '', indicaciones: '', duracion: '' });
          this.mostrarFormReceta.set(false);
          this.toast.exito(`Receta emitida: ${nueva.medicamento}.`);
        },
        error: (error) => {
          this.errorGuardarReceta.set(obtenerMensajeError(error));
        },
      });
  }

  formatearFechaHora(iso: string): string {
    if (!iso || iso.length < 16) return iso ?? '';
    return `${formatearFecha(parteFecha(iso))} ${parteHora(iso)}`;
  }
}
