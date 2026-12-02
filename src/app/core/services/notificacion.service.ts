import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, finalize, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { FiltrosNotificacion, Notificacion } from '../models/notificacion.model';
import { sinToastDeError } from '../utils/http-context';

@Injectable({
  providedIn: 'root',
})
export class NotificacionService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/notificaciones`;

  // Listado activo de la vista /notificaciones (respetando filtros aplicados)
  private readonly _notificaciones = signal<Notificacion[]>([]);
  readonly notificaciones = this._notificaciones.asReadonly();
  readonly cargando = signal<boolean>(false);

  // Resumen global sin filtros para la campana y el popover del header
  private readonly _resumenHeader = signal<Notificacion[]>([]);
  readonly recientes = computed<Notificacion[]>(() => this._resumenHeader().slice(0, 6));
  readonly totalHeader = computed<number>(() => this._resumenHeader().length);
  readonly cargandoHeader = signal<boolean>(false);

  // GET /api/notificaciones?tipo=&estadoEntrega=&citaId=
  listar(filtros?: FiltrosNotificacion): Observable<Notificacion[]> {
    const params = this.construirParams(filtros);
    const sinFiltros = params.keys().length === 0;

    this.cargando.set(true);
    return this.http.get<ApiResponse<Notificacion[]>>(this.url, { params }).pipe(
      map(({ data }) => data),
      tap((lista) => {
        this._notificaciones.set(lista);
        if (sinFiltros) {
          this._resumenHeader.set(lista);
        }
      }),
      finalize(() => this.cargando.set(false))
    );
  }

  // Carga silenciosa para la campana del header (ADMIN y RECEPCION)
  cargarResumenHeader(): void {
    this.cargandoHeader.set(true);
    this.http
      .get<ApiResponse<Notificacion[]>>(this.url, { context: sinToastDeError() })
      .pipe(
        map(({ data }) => data),
        tap((lista) => this._resumenHeader.set(lista)),
        finalize(() => this.cargandoHeader.set(false))
      )
      .subscribe({ error: () => {} });
  }

  limpiar(): void {
    this._notificaciones.set([]);
    this._resumenHeader.set([]);
  }

  private construirParams(filtros?: FiltrosNotificacion): HttpParams {
    let params = new HttpParams();
    if (!filtros) {
      return params;
    }
    if (filtros.tipo) {
      params = params.set('tipo', filtros.tipo);
    }
    if (filtros.estadoEntrega) {
      params = params.set('estadoEntrega', filtros.estadoEntrega);
    }
    if (filtros.citaId != null && Number.isInteger(filtros.citaId) && filtros.citaId > 0) {
      params = params.set('citaId', String(filtros.citaId));
    }
    return params;
  }
}
