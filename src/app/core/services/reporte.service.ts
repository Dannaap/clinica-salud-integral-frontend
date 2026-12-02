import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpResponse } from '@angular/common/http';
import { Observable, finalize, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { ReporteDiario } from '../models/reporte.model';

@Injectable({
  providedIn: 'root',
})
export class ReporteService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/reportes`;

  private readonly _reporte = signal<ReporteDiario | null>(null);
  readonly reporte = this._reporte.asReadonly();

  readonly cargando = signal<boolean>(false);
  readonly descargandoExcel = signal<boolean>(false);
  readonly descargandoPdf = signal<boolean>(false);

  // GET /api/reportes/diario/{fecha}
  obtenerDiario(fecha: string): Observable<ReporteDiario> {
    this.cargando.set(true);
    return this.http.get<ApiResponse<ReporteDiario>>(`${this.url}/diario/${fecha}`).pipe(
      map(({ data }) => data),
      tap((reporte) => this._reporte.set(reporte)),
      finalize(() => this.cargando.set(false))
    );
  }

  // GET /api/reportes/diario/{fecha}/excel
  descargarExcel(fecha: string): Observable<string> {
    this.descargandoExcel.set(true);
    const nombrePorDefecto = `reporte-clinica-${fecha}.xlsx`;

    return this.http
      .get(`${this.url}/diario/${fecha}/excel`, {
        observe: 'response',
        responseType: 'blob',
      })
      .pipe(
        map((respuesta) => this.guardarBlob(respuesta, nombrePorDefecto)),
        finalize(() => this.descargandoExcel.set(false))
      );
  }

  // GET /api/reportes/diario/{fecha}/pdf
  descargarPdf(fecha: string): Observable<string> {
    this.descargandoPdf.set(true);
    const nombrePorDefecto = `reporte-clinica-${fecha}.pdf`;

    return this.http
      .get(`${this.url}/diario/${fecha}/pdf`, {
        observe: 'response',
        responseType: 'blob',
      })
      .pipe(
        map((respuesta) => this.guardarBlob(respuesta, nombrePorDefecto)),
        finalize(() => this.descargandoPdf.set(false))
      );
  }

  private guardarBlob(respuesta: HttpResponse<Blob>, nombrePorDefecto: string): string {
    const blob = respuesta.body;
    if (!blob) {
      throw new Error('El servidor devolvió un archivo vacío.');
    }

    const nombreArchivo = this.extraerNombreArchivo(
      respuesta.headers.get('content-disposition'),
      nombrePorDefecto
    );

    const urlTemporal = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = urlTemporal;
    enlace.download = nombreArchivo;
    enlace.style.display = 'none';
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    setTimeout(() => URL.revokeObjectURL(urlTemporal), 1000);

    return nombreArchivo;
  }

  private extraerNombreArchivo(
    contentDisposition: string | null,
    nombrePorDefecto: string
  ): string {
    if (!contentDisposition) {
      return nombrePorDefecto;
    }
    const coincidencia = /filename="?([^";\n]+)"?/i.exec(contentDisposition);
    return coincidencia?.[1]?.trim() || nombrePorDefecto;
  }
}
