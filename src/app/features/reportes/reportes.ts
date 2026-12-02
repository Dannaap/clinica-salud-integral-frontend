import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  LucideAngularModule,
  Calendar,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  FileSpreadsheet,
  FileText,
  Search,
  X,
  CalendarCheck,
  CheckCircle2,
  UserX,
  XCircle,
  TrendingDown,
  AlertCircle,
  ClipboardList,
} from 'lucide-angular';
import { ReporteService } from '../../core/services/reporte.service';
import { ToastService } from '../../core/services/toast.service';
import { ETIQUETAS_ESTADO_CITA, EstadoCita } from '../../core/models/cita.model';
import { FilaCitaReporte } from '../../core/models/reporte.model';
import { aFechaIso, formatearFecha, hoyIso } from '../../core/utils/fechas';
import { obtenerMensajeError } from '../../core/utils/http-error';

const PATRON_FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

@Component({
  selector: 'app-reportes',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule],
  templateUrl: './reportes.html',
  styleUrl: './reportes.scss',
})
export class ReportesComponent implements OnInit {
  private readonly reporteService = inject(ReporteService);
  private readonly toast = inject(ToastService);

  // Iconos Lucide
  readonly iconCalendar = Calendar;
  readonly iconChevronLeft = ChevronLeft;
  readonly iconChevronRight = ChevronRight;
  readonly iconRefresh = RefreshCw;
  readonly iconExcel = FileSpreadsheet;
  readonly iconPdf = FileText;
  readonly iconSearch = Search;
  readonly iconX = X;
  readonly iconTotal = CalendarCheck;
  readonly iconAtendidas = CheckCircle2;
  readonly iconAusentes = UserX;
  readonly iconCanceladas = XCircle;
  readonly iconAusentismo = TrendingDown;
  readonly iconAlert = AlertCircle;
  readonly iconDetalle = ClipboardList;

  // Estado reactivo del reporte
  readonly fechaSeleccionada = signal<string>(hoyIso());
  readonly estadoFiltro = signal<EstadoCita | 'TODOS'>('TODOS');
  readonly busqueda = signal<string>('');
  readonly errorCarga = signal<string | null>(null);

  readonly reporte = this.reporteService.reporte;
  readonly cargando = this.reporteService.cargando;
  readonly descargandoExcel = this.reporteService.descargandoExcel;
  readonly descargandoPdf = this.reporteService.descargandoPdf;

  readonly fechaFormateada = computed(() => {
    const fecha = this.fechaSeleccionada();
    return PATRON_FECHA_ISO.test(fecha) ? formatearFecha(fecha) : fecha;
  });

  readonly esHoy = computed(() => this.fechaSeleccionada() === hoyIso());

  readonly citasReservadas = computed(() => {
    const r = this.reporte();
    if (!r) return 0;
    return Math.max(0, r.totalCitas - r.atendidas - r.ausentes - r.canceladas);
  });

  readonly totalRegistrosDia = computed(() => this.reporte()?.citas?.length ?? 0);

  readonly citasFiltradas = computed<FilaCitaReporte[]>(() => {
    const filas = this.reporte()?.citas ?? [];
    const estado = this.estadoFiltro();
    const termino = this.busqueda().trim().toLowerCase();

    return filas.filter((f) => {
      if (estado !== 'TODOS' && f.estado !== estado) return false;
      if (!termino) return true;

      return (
        f.paciente.toLowerCase().includes(termino) ||
        f.dni.toLowerCase().includes(termino) ||
        f.medico.toLowerCase().includes(termino) ||
        f.especialidad.toLowerCase().includes(termino) ||
        f.motivo.toLowerCase().includes(termino) ||
        f.diagnostico.toLowerCase().includes(termino) ||
        f.codigoCie10.toLowerCase().includes(termino) ||
        f.recetaResumen.toLowerCase().includes(termino)
      );
    });
  });

  ngOnInit(): void {
    this.consultarReporte();
  }

  consultarReporte(): void {
    const fecha = this.fechaSeleccionada();
    if (!PATRON_FECHA_ISO.test(fecha)) {
      this.toast.error('Selecciona una fecha válida para consultar el reporte.');
      return;
    }

    this.errorCarga.set(null);
    this.reporteService.obtenerDiario(fecha).subscribe({
      error: (error) => {
        this.errorCarga.set(obtenerMensajeError(error));
      },
    });
  }

  onFechaChange(event: Event): void {
    const valor = (event.target as HTMLInputElement).value;
    if (!PATRON_FECHA_ISO.test(valor)) return;
    this.fechaSeleccionada.set(valor);
    this.limpiarFiltrosLocales();
    this.consultarReporte();
  }

  moverDia(delta: number): void {
    const fecha = this.fechaSeleccionada();
    if (!PATRON_FECHA_ISO.test(fecha)) return;

    const [anio, mes, dia] = fecha.split('-').map(Number);
    const nueva = new Date(anio, mes - 1, dia + delta);
    this.fechaSeleccionada.set(aFechaIso(nueva));
    this.limpiarFiltrosLocales();
    this.consultarReporte();
  }

  irAHoy(): void {
    this.fechaSeleccionada.set(hoyIso());
    this.limpiarFiltrosLocales();
    this.consultarReporte();
  }

  setEstadoFiltro(estado: EstadoCita | 'TODOS'): void {
    this.estadoFiltro.set(estado);
  }

  onBusquedaInput(event: Event): void {
    this.busqueda.set((event.target as HTMLInputElement).value);
  }

  limpiarFiltrosLocales(): void {
    this.estadoFiltro.set('TODOS');
    this.busqueda.set('');
  }

  etiquetaEstado(estado: EstadoCita): string {
    return ETIQUETAS_ESTADO_CITA[estado] ?? estado;
  }

  descargarExcel(): void {
    const fecha = this.fechaSeleccionada();
    if (!PATRON_FECHA_ISO.test(fecha) || this.descargandoExcel()) return;

    this.reporteService.descargarExcel(fecha).subscribe({
      next: (nombre) => {
        this.toast.exito(`Reporte Excel descargado (${nombre}).`);
      },
      error: () => {},
    });
  }

  descargarPdf(): void {
    const fecha = this.fechaSeleccionada();
    if (!PATRON_FECHA_ISO.test(fecha) || this.descargandoPdf()) return;

    this.reporteService.descargarPdf(fecha).subscribe({
      next: (nombre) => {
        this.toast.exito(`Reporte PDF descargado (${nombre}).`);
      },
      error: () => {},
    });
  }
}
