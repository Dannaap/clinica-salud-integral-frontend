import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { NotificacionService } from '../../../core/services/notificacion.service';
import { UsuarioService } from '../../../core/services/usuario.service';
import { TurnoService } from '../../../core/services/turno.service';
import {
  ETIQUETAS_ESTADO_NOTIFICACION,
  ETIQUETAS_TIPO_NOTIFICACION,
  EstadoEntregaNotificacion,
  TipoNotificacion,
} from '../../../core/models/notificacion.model';
import { formatearFecha, parteFecha, parteHora } from '../../../core/utils/fechas';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './header.html',
  styleUrl: './header.scss',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'cerrarPanelNotificaciones()',
  },
})
export class HeaderComponent {
  readonly usuarioService = inject(UsuarioService, { optional: true });
  private readonly turnoService = inject(TurnoService, { optional: true });
  private readonly router = inject(Router, { optional: true });
  private readonly authService = inject(AuthService, { optional: true });
  private readonly notificacionService = inject(NotificacionService, { optional: true });
  private readonly elementRef = inject(ElementRef<HTMLElement>);

  @Input() titulo: string = 'Inicio';
  @Input() subtitulo: string = 'Resumen general del día';
  @Input() placeholder: string = 'Buscar paciente por DNI, nombre o cita...';
  @Input() nombre: string = 'Dr. Juan Pérez';
  @Input() rol: string = '';
  @Input() iniciales: string = 'JP';
  @Output() menuToggle = new EventEmitter<void>();
  @Output() searchChange = new EventEmitter<string>();
  @Output() busqueda = new EventEmitter<string>();

  readonly panelNotificacionesAbierto = signal<boolean>(false);

  // El backend restringe GET /api/notificaciones a ADMIN y RECEPCION
  readonly puedeVerNotificaciones = computed<boolean>(() => {
    const info = this.authService?.usuarioActual();
    return Boolean(info?.esAdmin || info?.esRecepcion);
  });

  readonly notificacionesRecientes = computed(() => this.notificacionService?.recientes() ?? []);
  readonly totalNotificaciones = computed(() => this.notificacionService?.totalHeader() ?? 0);
  readonly cargandoNotificaciones = computed(
    () => this.notificacionService?.cargandoHeader() ?? false
  );

  readonly badgeNotificaciones = computed(() => {
    const total = this.totalNotificaciones();
    if (total <= 0) return '';
    return total > 99 ? '99+' : String(total);
  });

  constructor() {
    effect(() => {
      if (this.puedeVerNotificaciones()) {
        this.notificacionService?.cargarResumenHeader();
      } else {
        this.panelNotificacionesAbierto.set(false);
        this.notificacionService?.limpiar();
      }
    });
  }

  onSearchChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.searchChange.emit(input.value);
    if (this.enTurnos && this.turnoService) {
      this.turnoService.setBusqueda(input.value);
      return;
    }
    if (this.usuarioService) {
      this.usuarioService.setBusqueda(input.value);
    }
  }

  // En /turnos el buscador del header filtra el listado de turnos
  get enTurnos(): boolean {
    return !!this.router?.url.startsWith('/turnos');
  }

  get valorBusqueda(): string {
    if (this.enTurnos && this.turnoService) {
      return this.turnoService.busqueda();
    }
    return this.usuarioService?.busqueda() || '';
  }

  buscar(termino: string): void {
    const valor = termino.trim();
    if (!valor) return;
    this.busqueda.emit(valor);
    if (this.router && !this.router.url.startsWith('/usuarios') && !this.enTurnos) {
      this.router.navigate(['/pacientes/listado'], {
        queryParams: { dni: valor },
      });
    }
  }

  toggleNotificaciones(event: Event): void {
    event.stopPropagation();
    const abrir = !this.panelNotificacionesAbierto();
    this.panelNotificacionesAbierto.set(abrir);
    if (abrir && this.puedeVerNotificaciones()) {
      this.notificacionService?.cargarResumenHeader();
    }
  }

  recargarNotificaciones(event: Event): void {
    event.stopPropagation();
    this.notificacionService?.cargarResumenHeader();
  }

  cerrarPanelNotificaciones(): void {
    this.panelNotificacionesAbierto.set(false);
  }

  onDocumentClick(event: Event): void {
    if (!this.panelNotificacionesAbierto()) return;
    const objetivo = event.target as Node | null;
    if (objetivo && !this.elementRef.nativeElement.contains(objetivo)) {
      this.panelNotificacionesAbierto.set(false);
    }
  }

  irANotificaciones(): void {
    this.panelNotificacionesAbierto.set(false);
    this.router?.navigate(['/notificaciones']);
  }

  etiquetaTipo(tipo: TipoNotificacion): string {
    return ETIQUETAS_TIPO_NOTIFICACION[tipo] ?? tipo;
  }

  etiquetaEstado(estado: EstadoEntregaNotificacion): string {
    return ETIQUETAS_ESTADO_NOTIFICACION[estado] ?? estado;
  }

  formatearFechaHora(iso: string): string {
    if (!iso || iso.length < 16) return iso ?? '';
    return `${formatearFecha(parteFecha(iso))} ${parteHora(iso)}`;
  }
}
