import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import {
  LucideAngularModule,
  Pencil,
  Lock,
  X,
  Eye,
  EyeOff,
  CheckCircle2,
  Circle,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  LogOut,
} from 'lucide-angular';
import { AuthService } from '../../core/services/auth.service';
import { CuentaService } from '../../core/services/cuenta.service';
import { ToastService } from '../../core/services/toast.service';
import { obtenerMensajeError } from '../../core/utils/http-error';
import { Rol } from '../../core/models/usuario.model';

const ETIQUETAS_ROL: Record<Rol, string> = {
  ADMIN: 'Administrador',
  RECEPCION: 'Recepción',
  MEDICO: 'Médico',
};

function sinSoloEspacios(control: AbstractControl): ValidationErrors | null {
  const valor = control.value;
  if (typeof valor === 'string' && valor.length > 0 && valor.trim().length === 0) {
    return { soloEspacios: true };
  }
  return null;
}

// Misma política de seguridad que el formulario de login y alta de usuarios
function passwordComplexityValidator(control: AbstractControl): ValidationErrors | null {
  const pwd = (control.value ?? '') as string;
  if (!pwd) {
    return null;
  }

  const minLength = pwd.length >= 8;
  const hasUppercase = /[A-Z]/.test(pwd);
  const hasLowercase = /[a-z]/.test(pwd);
  const hasNumber = /[0-9]/.test(pwd);
  const hasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pwd);

  const errors: ValidationErrors = {};
  if (!minLength) {
    errors['minlength'] = { requiredLength: 8, actualLength: pwd.length };
  }
  if (!hasUppercase || !hasLowercase || !hasNumber || !hasSpecial) {
    errors['complexity'] = true;
  }

  return Object.keys(errors).length > 0 ? errors : null;
}

function validarCambioContrasena(group: AbstractControl): ValidationErrors | null {
  const actual = (group.get('contrasenaActual')?.value ?? '') as string;
  const nueva = (group.get('contrasenaNueva')?.value ?? '') as string;
  const confirmar = (group.get('confirmarContrasena')?.value ?? '') as string;

  const errors: ValidationErrors = {};

  if (actual && nueva && actual === nueva) {
    errors['contrasenaIgualActual'] = true;
  }
  if (confirmar && nueva !== confirmar) {
    errors['contrasenasNoCoinciden'] = true;
  }

  return Object.keys(errors).length > 0 ? errors : null;
}

@Component({
  selector: 'app-perfil',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, LucideAngularModule],
  templateUrl: './perfil.html',
  styleUrl: './perfil.scss',
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class PerfilComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly cuentaService = inject(CuentaService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  // Iconos Lucide
  readonly iconPencil = Pencil;
  readonly iconLock = Lock;
  readonly iconX = X;
  readonly iconEye = Eye;
  readonly iconEyeOff = EyeOff;
  readonly iconCheckCircle = CheckCircle2;
  readonly iconCircle = Circle;
  readonly iconAlertTriangle = AlertTriangle;
  readonly iconAlertCircle = AlertCircle;
  readonly iconRefresh = RefreshCw;
  readonly iconLogOut = LogOut;

  // Estado general de cuenta
  readonly cargandoCuenta = this.cuentaService.cargando;
  readonly errorCarga = signal<string | null>(null);
  readonly requiereReautenticacion = signal<boolean>(false);

  // Estado del modal de edición de perfil
  readonly modalEditarAbierto = signal<boolean>(false);
  readonly guardandoPerfil = signal<boolean>(false);
  readonly errorEditar = signal<string | null>(null);

  // Estado del modal de cambio de contraseña
  readonly modalContrasenaAbierto = signal<boolean>(false);
  readonly guardandoContrasena = signal<boolean>(false);
  readonly errorContrasena = signal<string | null>(null);
  readonly mostrarActual = signal<boolean>(false);
  readonly mostrarNueva = signal<boolean>(false);
  readonly mostrarConfirmar = signal<boolean>(false);

  // Datos consolidados del perfil (prioriza GET /api/cuenta con respaldo en la sesión)
  readonly perfil = computed(() => {
    const cuentaApi = this.cuentaService.cuenta();
    const sesionUsuario = this.authService.obtenerUsuario();
    const infoSesion = this.authService.usuarioActual();

    const nombres = cuentaApi?.nombres ?? sesionUsuario?.nombre ?? '';
    const apellidos = cuentaApi?.apellidos ?? sesionUsuario?.apellidos ?? '';
    const email = cuentaApi?.email ?? sesionUsuario?.email ?? '';
    const dni = cuentaApi?.dni ?? sesionUsuario?.dni ?? '';
    const rol = cuentaApi?.rol ?? sesionUsuario?.rol;
    const rolLabel = rol ? (ETIQUETAS_ROL[rol] ?? rol) : (infoSesion?.rolLabel ?? '');
    const nombreCompleto = `${nombres} ${apellidos}`.trim();
    const iniciales = `${nombres.charAt(0)}${apellidos.charAt(0)}`.toUpperCase() || 'U';

    return {
      nombres,
      apellidos,
      nombreCompleto,
      iniciales,
      email,
      dni,
      rolLabel,
      especialidad: infoSesion?.especialidad,
    };
  });

  // Formulario reactivo: Editar perfil (PUT /api/cuenta)
  readonly formPerfil = this.fb.nonNullable.group({
    nombres: ['', [Validators.required, sinSoloEspacios, Validators.maxLength(100)]],
    apellidos: ['', [Validators.required, sinSoloEspacios, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
  });

  private readonly valoresPerfil = toSignal(this.formPerfil.valueChanges, {
    initialValue: this.formPerfil.getRawValue(),
  });

  readonly emailModificado = computed(() => {
    const emailActual = this.perfil().email.trim().toLowerCase();
    const emailFormulario = (this.valoresPerfil().email ?? '').trim().toLowerCase();
    return Boolean(emailActual && emailFormulario && emailActual !== emailFormulario);
  });

  readonly hayCambiosPerfil = computed(() => {
    const actual = this.perfil();
    const form = this.valoresPerfil();
    return (
      (form.nombres ?? '').trim() !== actual.nombres.trim() ||
      (form.apellidos ?? '').trim() !== actual.apellidos.trim() ||
      (form.email ?? '').trim() !== actual.email.trim()
    );
  });

  // Formulario reactivo: Cambiar contraseña (PUT /api/cuenta/contrasena)
  readonly formContrasena = this.fb.nonNullable.group(
    {
      contrasenaActual: ['', [Validators.required]],
      contrasenaNueva: ['', [Validators.required, passwordComplexityValidator]],
      confirmarContrasena: ['', [Validators.required]],
    },
    { validators: validarCambioContrasena }
  );

  private readonly valoresContrasena = toSignal(this.formContrasena.valueChanges, {
    initialValue: this.formContrasena.getRawValue(),
  });

  readonly passwordChecks = computed(() => {
    const actual = this.valoresContrasena().contrasenaActual ?? '';
    const pwd = this.valoresContrasena().contrasenaNueva ?? '';
    return {
      minLength: pwd.length >= 8,
      hasUppercase: /[A-Z]/.test(pwd),
      hasLowercase: /[a-z]/.test(pwd),
      hasNumber: /[0-9]/.test(pwd),
      hasSpecial: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pwd),
      distintaActual: pwd.length > 0 && actual !== pwd,
    };
  });

  ngOnInit(): void {
    this.cargarCuenta();
  }

  cargarCuenta(): void {
    this.errorCarga.set(null);
    this.cuentaService.obtenerCuenta().subscribe({
      error: (error) => {
        this.errorCarga.set(obtenerMensajeError(error));
      },
    });
  }

  onEscape(): void {
    if (this.modalEditarAbierto()) {
      this.cerrarEditarPerfil();
    } else if (this.modalContrasenaAbierto()) {
      this.cerrarCambiarContrasena();
    }
  }

  // ─── Editar perfil ────────────────────────────────────────

  abrirEditarPerfil(): void {
    const datos = this.perfil();
    this.errorEditar.set(null);
    this.formPerfil.reset({
      nombres: datos.nombres,
      apellidos: datos.apellidos,
      email: datos.email,
    });
    this.modalEditarAbierto.set(true);
  }

  cerrarEditarPerfil(): void {
    if (this.guardandoPerfil()) return;
    this.modalEditarAbierto.set(false);
    this.errorEditar.set(null);
  }

  tieneErrorPerfil(control: keyof typeof this.formPerfil.controls): boolean {
    const campo = this.formPerfil.controls[control];
    return campo.invalid && campo.touched;
  }

  guardarPerfil(): void {
    if (this.formPerfil.invalid) {
      this.formPerfil.markAllAsTouched();
      return;
    }

    if (!this.hayCambiosPerfil()) {
      this.toast.info('No hay cambios pendientes por guardar.');
      this.modalEditarAbierto.set(false);
      return;
    }

    const emailAnterior = this.perfil().email.trim().toLowerCase();
    const raw = this.formPerfil.getRawValue();
    const payload = {
      nombres: raw.nombres.trim(),
      apellidos: raw.apellidos.trim(),
      email: raw.email.trim(),
    };
    const cambioEmail = emailAnterior !== payload.email.toLowerCase();

    this.errorEditar.set(null);
    this.guardandoPerfil.set(true);

    this.cuentaService
      .actualizarCuenta(payload)
      .pipe(finalize(() => this.guardandoPerfil.set(false)))
      .subscribe({
        next: () => {
          this.modalEditarAbierto.set(false);
          if (cambioEmail) {
            this.requiereReautenticacion.set(true);
            this.toast.info(
              'Perfil actualizado. Como cambiaste tu correo electrónico, vuelve a iniciar sesión para renovar tu sesión.'
            );
          } else {
            this.toast.exito('Los datos de tu perfil se actualizaron correctamente.');
          }
        },
        error: (error) => {
          this.errorEditar.set(obtenerMensajeError(error));
        },
      });
  }

  // ─── Cambiar contraseña ───────────────────────────────────

  abrirCambiarContrasena(): void {
    this.errorContrasena.set(null);
    this.mostrarActual.set(false);
    this.mostrarNueva.set(false);
    this.mostrarConfirmar.set(false);
    this.formContrasena.reset({
      contrasenaActual: '',
      contrasenaNueva: '',
      confirmarContrasena: '',
    });
    this.modalContrasenaAbierto.set(true);
  }

  cerrarCambiarContrasena(): void {
    if (this.guardandoContrasena()) return;
    this.modalContrasenaAbierto.set(false);
    this.errorContrasena.set(null);
  }

  tieneErrorContrasena(control: keyof typeof this.formContrasena.controls): boolean {
    const campo = this.formContrasena.controls[control];
    return campo.invalid && campo.touched;
  }

  mostrarErrorIgualActual(): boolean {
    const nueva = this.formContrasena.controls.contrasenaNueva;
    return this.formContrasena.hasError('contrasenaIgualActual') && (nueva.touched || nueva.dirty);
  }

  mostrarErrorNoCoinciden(): boolean {
    const confirmar = this.formContrasena.controls.confirmarContrasena;
    return (
      this.formContrasena.hasError('contrasenasNoCoinciden') &&
      (confirmar.touched || confirmar.dirty)
    );
  }

  guardarContrasena(): void {
    if (this.formContrasena.invalid) {
      this.formContrasena.markAllAsTouched();
      return;
    }

    const { contrasenaActual, contrasenaNueva } = this.formContrasena.getRawValue();

    this.errorContrasena.set(null);
    this.guardandoContrasena.set(true);

    this.cuentaService
      .cambiarContrasena({ contrasenaActual, contrasenaNueva })
      .pipe(finalize(() => this.guardandoContrasena.set(false)))
      .subscribe({
        next: () => {
          this.modalContrasenaAbierto.set(false);
          this.formContrasena.reset({
            contrasenaActual: '',
            contrasenaNueva: '',
            confirmarContrasena: '',
          });
          this.toast.exito('Tu contraseña ha sido actualizada correctamente.');
        },
        error: (error) => {
          this.errorContrasena.set(obtenerMensajeError(error));
        },
      });
  }

  // ─── Re-autenticación tras cambio de correo ───────────────

  reautenticar(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
