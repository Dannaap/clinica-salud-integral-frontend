import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, finalize, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  ActualizarCuentaRequest,
  CambiarContrasenaRequest,
  UsuarioDTO,
} from '../models/usuario.model';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root',
})
export class CuentaService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly url = `${environment.apiUrl}/cuenta`;

  private readonly _cuenta = signal<UsuarioDTO | null>(null);
  readonly cuenta = this._cuenta.asReadonly();
  readonly cargando = signal<boolean>(false);

  // GET /api/cuenta
  obtenerCuenta(): Observable<UsuarioDTO> {
    this.cargando.set(true);
    return this.http.get<ApiResponse<UsuarioDTO>>(this.url).pipe(
      map(({ data }) => data),
      tap((cuenta) => {
        this._cuenta.set(cuenta);
        this.authService.actualizarUsuarioSesion(cuenta);
      }),
      finalize(() => this.cargando.set(false))
    );
  }

  // PUT /api/cuenta
  actualizarCuenta(request: ActualizarCuentaRequest): Observable<UsuarioDTO> {
    return this.http.put<ApiResponse<UsuarioDTO>>(this.url, request).pipe(
      map(({ data }) => data),
      tap((cuenta) => {
        this._cuenta.set(cuenta);
        this.authService.actualizarUsuarioSesion(cuenta);
      })
    );
  }

  // PUT /api/cuenta/contrasena
  cambiarContrasena(request: CambiarContrasenaRequest): Observable<void> {
    return this.http
      .put<ApiResponse<null>>(`${this.url}/contrasena`, request)
      .pipe(map(() => undefined));
  }
}
