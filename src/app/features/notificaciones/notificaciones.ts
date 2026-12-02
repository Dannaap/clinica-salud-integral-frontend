import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  LucideAngularModule,
  Bell,
  CheckCircle2,
  Clock,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  Search,
  X,
} from 'lucide-angular';
import { NotificacionService } from '../../core/services/notificacion.service';
import { ToastService } from '../../core/services/toast.service';
import {
  ETIQUETAS_ESTADO_NOTIFICACION,
  ETIQUETAS_TIPO_NOTIFICACION,
  EstadoEntregaNotificacion,
  Notificacion,
  TipoNotificacion,
} from '../../core/models/notificacion.model';
import { formatearFecha, parteFecha, parteHora } from '../../core/utils/fechas';
import { obtenerMensajeError } from '../../core/utils/http-error';

@Component({
  selector: 'app-notificaciones',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule],
  templateUrl: './notificaciones.html',
  styleUrl: './notificaciones.scss',
})
export class NotificacionesComponent implements OnInit {
  private readonly notificacionService = inject(NotificacionService);
  private readonly toast = inject(ToastService);

  // Iconos Lucide
  readonly iconBell = Bell;
  readonly iconCheck = CheckCircle2;
  readonly iconClock = Clock;
  readonly iconWarning = AlertTriangle;
  readonly iconError = AlertCircle;
  readonly iconRefresh = RefreshCw;
  readonly iconSearch = Search;
  readonly iconX = X;

  // Filtros (tipo, estadoEntrega y citaId consultan al backend; busqueda filtra localmente)
  readonly filtroTipo = signal<TipoNotificacion | ''>('');
  readonly filtroEstado = signal<EstadoEntregaNotificacion | ''>('');
  readonly filtroCitaId = signal<string>('');
  readonly busqueda = signal<string>('');
  readonly errorCarga = signal<string | null>(null);

  readonly notificaciones = this.notificacionService.notificaciones;
  readonly cargando = this.notificacionService.cargando;

  readonly hayFiltrosActivos = computed(
    () =>
      Boolean(
        this.filtroTipo() ||
          this.filtroEstado() ||
          this.filtroCitaId().trim() ||
          this.busqueda().trim()
      )
  );

  readonly notificacionesFiltradas = computed<Notificacion[]>(() => {
    const termino = this.busqueda().trim().toLowerCase();
    const lista = this.notificaciones();
    if (!termino) return lista;

    return lista.filter(
      (n) =>
        n.paciente.toLowerCase().includes(termino) ||
        n.destinatario.toLowerCase().includes(termino) ||
        n.mensaje.toLowerCase().includes(termino) ||
        String(n.citaId).includes(termino)
    );
  });

  readonly stats = computed(() => {
    const lista = this.notificacionesFiltradas();
    const enviadas = lista.filter((n) => n.estadoEntrega === 'ENVIADA').length;
    const registradas = lista.filter((n) => n.estadoEntrega === 'REGISTRADA').length;
    const sinCorreo = lista.filter((n) => n.estadoEntrega === 'SIN_CORREO').length;
    const errores = lista.filter((n) => n.estadoEntrega === 'ERROR').length;

    return {
      total: lista.length,
      enviadas,
      registradas,
      sinCorreo,
      errores,
      incidencias: sinCorreo + errores,
    };
  });

  ngOnInit(): void {
    this.cargarNotificaciones();
  }

  cargarNotificaciones(mostrarAvisoExito = false): void {
    const citaTexto = this.filtroCitaId().trim();
    let citaId: number | null = null;

    if (citaTexto) {
      const numero = Number(citaTexto);
      if (!Number.isInteger(numero) || numero <= 0) {
        this.toast.error('El número de cita debe ser un entero positivo.');
        return;
      }
      citaId = numero;
    }

    this.errorCarga.set(null);
    this.notificacionService
      .listar({
        tipo: this.filtroTipo(),
        estadoEntrega: this.filtroEstado(),
        citaId,
      })
      .subscribe({
        next: () => {
          if (mostrarAvisoExito) {
            this.toast.exito('Historial de notificaciones actualizado.');
          }
        },
        error: (error) => {
          this.errorCarga.set(obtenerMensajeError(error));
        },
      });
  }

  onTipoChange(event: Event): void {
    this.filtroTipo.set((event.target as HTMLSelectElement).value as TipoNotificacion | '');
    this.cargarNotificaciones();
  }

  onEstadoChange(event: Event): void {
    this.filtroEstado.set(
      (event.target as HTMLSelectElement).value as EstadoEntregaNotificacion | ''
    );
    this.cargarNotificaciones();
  }

  onCitaIdInput(event: Event): void {
    this.filtroCitaId.set((event.target as HTMLInputElement).value);
  }

  aplicarFiltroCita(): void {
    this.cargarNotificaciones();
  }

  onBusquedaInput(event: Event): void {
    this.busqueda.set((event.target as HTMLInputElement).value);
  }

  limpiarFiltros(): void {
    this.filtroTipo.set('');
    this.filtroEstado.set('');
    this.filtroCitaId.set('');
    this.busqueda.set('');
    this.cargarNotificaciones();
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
