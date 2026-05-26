import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AutenticacionService } from '../../services/autenticacion.service';
import { ToastController } from '@ionic/angular';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
})
export class LoginPage implements OnInit {
  
  formulario!: FormGroup;
  cargando = false;
  mostrarContrasena = false;

  constructor(
    private formBuilder: FormBuilder,
    private autenticacion: AutenticacionService,
    private router: Router,
    private toastController: ToastController
  ) {}

  ngOnInit() {
    this.formulario = this.formBuilder.group({
      correo: ['', [Validators.required, Validators.email]],
      contrasena: ['', [Validators.required, Validators.minLength(6)]]
    });

    this.redirigirSiSesionActiva();
  }

  private async redirigirSiSesionActiva() {
    const ruta = await this.autenticacion.obtenerRutaPostLogin();
    if (ruta !== '/login') {
      this.router.navigate([ruta]);
    }
  }

  get correo() {
    return this.formulario.get('correo');
  }

  get contrasena() {
    return this.formulario.get('contrasena');
  }

  async loginConCorreo() {
    if (this.formulario.invalid) {
      this.mostrarToast('Por favor completa todos los campos', 'danger');
      return;
    }

    this.cargando = true;
    try {
      const { correo, contrasena } = this.formulario.value;
      await this.autenticacion.loginConCorreo(correo, contrasena);
      
      this.mostrarToast('¡Bienvenido!', 'success');
      const ruta = await this.autenticacion.obtenerRutaPostLogin();
      this.router.navigate([ruta]);
    } catch (error: any) {
      this.mostrarToast(error, 'danger');
    } finally {
      this.cargando = false;
    }
  }

  async loginConGoogle() {
    this.cargando = true;
    try {
      const user = await this.autenticacion.loginConGoogle();

      if (!user) {
        this.mostrarToast('Continua con Google en la ventana abierta...', 'primary');
        return;
      }

      this.mostrarToast('¡Bienvenido!', 'success');
      const ruta = await this.autenticacion.obtenerRutaPostLogin();
      this.router.navigate([ruta]);
    } catch (error: any) {
      this.mostrarToast(error, 'danger');
    } finally {
      this.cargando = false;
    }
  }

  irARegistro() {
    this.router.navigate(['/registro']);
  }

  toggleContrasena() {
    this.mostrarContrasena = !this.mostrarContrasena;
  }

  private async mostrarToast(mensaje: string, color: string) {
    const toast = await this.toastController.create({
      message: mensaje,
      duration: 3000,
      color: color,
      position: 'top'
    });
    toast.present();
  }
}
