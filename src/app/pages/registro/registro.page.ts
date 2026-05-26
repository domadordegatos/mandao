import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { Router } from '@angular/router';
import { AutenticacionService } from '../../services/autenticacion.service';
import { ToastController } from '@ionic/angular';

@Component({
  selector: 'app-registro',
  templateUrl: './registro.page.html',
  styleUrls: ['./registro.page.scss'],
})
export class RegistroPage implements OnInit {

  formulario!: FormGroup;
  cargando = false;
  mostrarContrasena = false;
  mostrarConfirmar = false;
  paso = 1; // Paso 1: Registro básico, Paso 2: Tipo de usuario

  tipoARegistrar: 'usuario' | 'repartidor' | null = null;
  procesandoTipo = false;

  constructor(
    private formBuilder: FormBuilder,
    private autenticacion: AutenticacionService,
    private router: Router,
    private toastController: ToastController
  ) {}

  ngOnInit() {
    this.inicializarFormulario();
    this.recuperarPasoSiYaAutenticado();
  }

  private async recuperarPasoSiYaAutenticado() {
    const usuario = await this.autenticacion.obtenerUsuarioActual();
    if (usuario) {
      this.paso = 2;
    }
  }

  inicializarFormulario() {
    this.formulario = this.formBuilder.group({
      correo: ['', [Validators.required, Validators.email]],
      contrasena: ['', [Validators.required, Validators.minLength(6)]],
      confirmarContrasena: ['', [Validators.required]]
    }, {
      validators: this.validarContrasenasCoincidenValidator()
    });
  }

  validarContrasenasCoincidenValidator() {
    return (control: AbstractControl): ValidationErrors | null => {
      const contrasena = control.get('contrasena');
      const confirmar = control.get('confirmarContrasena');

      if (contrasena && confirmar && contrasena.value !== confirmar.value) {
        confirmar.setErrors({ 'noCoinciden': true });
        return { 'noCoinciden': true };
      } else {
        if (confirmar && confirmar.hasError('noCoinciden')) {
          confirmar.setErrors(null);
        }
      }

      return null;
    };
  }

  get correo() {
    return this.formulario.get('correo');
  }

  get contrasena() {
    return this.formulario.get('contrasena');
  }

  get confirmarContrasena() {
    return this.formulario.get('confirmarContrasena');
  }

  async registrarConCorreo() {
    if (this.formulario.invalid) {
      this.mostrarToast('Por favor completa todos los campos correctamente', 'danger');
      return;
    }

    this.cargando = true;
    try {
      const { correo, contrasena } = this.formulario.value;
      await this.autenticacion.registroConCorreo(correo, contrasena);
      
      this.mostrarToast('Registro creado. Revisa tu correo para verificar la cuenta.', 'success');
      this.paso = 2;
    } catch (error: any) {
      this.mostrarToast(error, 'danger');
    } finally {
      this.cargando = false;
    }
  }

  async registrarConGoogle() {
    this.cargando = true;
    try {
      const user = await this.autenticacion.registrarConGoogle();

      if (!user) {
        this.mostrarToast('Continua con Google en la ventana abierta...', 'primary');
        return;
      }

      this.mostrarToast('¡Registro con Google exitoso! Ahora selecciona tu tipo de usuario', 'success');
      this.paso = 2;
    } catch (error: any) {
      this.mostrarToast(error, 'danger');
    } finally {
      this.cargando = false;
    }
  }

  async seleccionarTipoYContinuar(tipo: 'usuario' | 'repartidor') {
    if (this.procesandoTipo) {
      return;
    }

    this.tipoARegistrar = tipo;
    this.procesandoTipo = true;

    try {
      // Mostrar feedback visual breve sin volver lenta la navegacion.
      const accion = tipo === 'usuario' ? this.continuarComoUsuario() : this.continuarComoRepartidor();
      await Promise.all([accion, this.esperar(180)]);
    } finally {
      this.procesandoTipo = false;
    }
  }

  async continuarComoUsuario() {
    const usuario = await this.autenticacion.obtenerUsuarioActual();
    if (!usuario) {
      this.router.navigate(['/login']);
      return;
    }

    this.autenticacion.establecerModoIngreso('usuario');

    if (this.autenticacion.requiereCompletarPerfil(usuario, 'usuario')) {
      this.mostrarToast('Completa tu perfil (incluyendo sexo) para ingresar.', 'warning');
      this.router.navigate(['/registro-usuario']);
      return;
    }

    // No bloquea la navegacion por una escritura de Firestore.
    this.autenticacion.confirmarComoUsuario(usuario.uid).catch((error) => {
      console.warn('No se pudo confirmar usuario inmediatamente:', error);
    });
    this.router.navigate(['/home']);
  }

  async continuarComoRepartidor() {
    const usuario = await this.autenticacion.obtenerUsuarioActual();
    if (!usuario) {
      this.router.navigate(['/login']);
      return;
    }

    this.autenticacion.establecerModoIngreso('repartidor');

    if (this.autenticacion.requiereCompletarPerfil(usuario, 'repartidor')) {
      this.mostrarToast('Completa tu perfil de delivery (incluyendo sexo) para continuar.', 'warning');
      this.router.navigate(['/registro-repartidor']);
      return;
    }

    const rutaRepartidor = this.autenticacion.obtenerRutaParaModoRepartidor(usuario);
    if (rutaRepartidor === '/registro-repartidor') {
      // Se actualiza en segundo plano para no retrasar la transicion.
      this.autenticacion.marcarComoFuturoRepartidor(usuario.uid).catch((error) => {
        console.warn('No se pudo marcar como repartidor inmediatamente:', error);
      });
    }

    this.router.navigate([rutaRepartidor]);
  }

  toggleContrasena() {
    this.mostrarContrasena = !this.mostrarContrasena;
  }

  toggleConfirmar() {
    this.mostrarConfirmar = !this.mostrarConfirmar;
  }

  irALogin() {
    this.router.navigate(['/login']);
  }

  volverPasoUno() {
    if (this.procesandoTipo) {
      return;
    }
    this.paso = 1;
  }

  async cerrarSesionDesdeSeleccion() {
    if (this.procesandoTipo) {
      return;
    }

    await this.autenticacion.logout();
    this.router.navigate(['/login']);
  }

  private esperar(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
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
