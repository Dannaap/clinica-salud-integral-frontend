import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import {
  LucideAngularModule,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Stethoscope,
  CalendarCheck,
  ClipboardList,
} from 'lucide-angular';

import { AuthService } from '../../../core/services/auth.service';
import { LoginRequest } from '../../../core/models/usuario.model';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    LucideAngularModule,
  ],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {

  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);

  readonly iconMail = Mail;
  readonly iconLock = Lock;
  readonly iconEye = Eye;
  readonly iconEyeOff = EyeOff;
  readonly iconAlertCircle = AlertCircle;
  readonly iconStethoscope = Stethoscope;
  readonly iconCalendarCheck = CalendarCheck;
  readonly iconClipboardList = ClipboardList;

  cargando = signal(false);
  errorMensaje = signal<string | null>(null);
  mostrarPassword = signal(false);

  formLogin: FormGroup = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
    recordarme: [false],
  });

  get email() {
    return this.formLogin.get('email')!;
  }

  get password() {
    return this.formLogin.get('password')!;
  }

  togglePassword(): void {
    this.mostrarPassword.update((v) => !v);
  }

  olvidePassword(): void {
    alert('La recuperación de contraseña estará disponible en un próximo sprint.');
  }

  onSubmit(): void {
    if (this.formLogin.invalid) {
      this.formLogin.markAllAsTouched();
      return;
    }

    this.cargando.set(true);
    this.errorMensaje.set(null);

    const credenciales: LoginRequest = {
      email: this.formLogin.value.email,
      password: this.formLogin.value.password,
    };

    this.authService.login(credenciales).subscribe({
      next: () => {
        this.cargando.set(false);
        this.router.navigate([this.authService.obtenerRutaDashboard()]);
      },
      error: (error) => {
        console.error('Error de login:', error);
        this.cargando.set(false);
        this.errorMensaje.set(
          error.message || 'Error al iniciar sesión. Intenta de nuevo.'
        );
      },
    });
  }
}