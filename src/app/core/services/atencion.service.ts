import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, finalize, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { Atencion, CrearRecetaRequest, Receta } from '../models/atencion.model';

@Injectable({
  providedIn: 'root',
})
export class AtencionService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/atenciones`;

  private readonly _atenciones = signal<Atencion[]>([]);
  readonly atenciones = this._atenciones.asReadonly();
  readonly cargando = signal<boolean>(false);

  // GET /api/atenciones (ADMIN ve todas; MEDICO ve sus atenciones)
  listar(): Observable<Atencion[]> {
    this.cargando.set(true);
    return this.http.get<ApiResponse<Atencion[]>>(this.url).pipe(
      map(({ data }) => data),
      tap((lista) => this._atenciones.set(lista)),
      finalize(() => this.cargando.set(false))
    );
  }

  // GET /api/atenciones/paciente/{pacienteId}
  listarPorPaciente(pacienteId: number): Observable<Atencion[]> {
    this.cargando.set(true);
    return this.http.get<ApiResponse<Atencion[]>>(`${this.url}/paciente/${pacienteId}`).pipe(
      map(({ data }) => data),
      tap((lista) => this._atenciones.set(lista)),
      finalize(() => this.cargando.set(false))
    );
  }

  // GET /api/atenciones/{atencionId}/recetas
  listarRecetas(atencionId: number): Observable<Receta[]> {
    return this.http
      .get<ApiResponse<Receta[]>>(`${this.url}/${atencionId}/recetas`)
      .pipe(map(({ data }) => data));
  }

  // POST /api/atenciones/{atencionId}/recetas
  crearReceta(atencionId: number, request: CrearRecetaRequest): Observable<Receta> {
    return this.http
      .post<ApiResponse<Receta>>(`${this.url}/${atencionId}/recetas`, request)
      .pipe(map(({ data }) => data));
  }
}
