import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { LoadingController, ToastController } from '@ionic/angular';
import { AutenticacionService } from '../../services/autenticacion.service';

@Component({
  selector: 'app-registro-usuario',
  templateUrl: './registro-usuario.page.html',
  styleUrls: ['./registro-usuario.page.scss'],
})
export class RegistroUsuarioPage implements OnInit {

  formulario!: FormGroup;
  cargando = false;
  usuarioActual: any = null;

  constructor(
    private formBuilder: FormBuilder,
    private autenticacion: AutenticacionService,
    private router: Router,
    private toastController: ToastController,
    private loadingController: LoadingController
  ) {}

  ngOnInit() {
    this.inicializarFormulario();
    this.obtenerUsuarioActual();
  }

  async obtenerUsuarioActual() {
    this.usuarioActual = await this.autenticacion.obtenerUsuarioActual();

    if (this.usuarioActual) {
      this.formulario.patchValue({
        nombre: this.usuarioActual.nombre || '',
        telefono: this.usuarioActual.telefono || '',
        documento: this.usuarioActual.documento || '',
        sexo: this.usuarioActual.sexo || ''
      });
    }
  }

  inicializarFormulario() {
    this.formulario = this.formBuilder.group({
      nombre: ['', [Validators.required, Validators.minLength(3)]],
      telefono: ['', [Validators.required, Validators.pattern(/^\d{10,}$/)]],
      documento: ['', [Validators.required, Validators.minLength(6)]],
      sexo: ['', [Validators.required]],
    });
  }

  get nombre() {
    return this.formulario.get('nombre');
  }

  get telefono() {
    return this.formulario.get('telefono');
  }

  get documento() {
    return this.formulario.get('documento');
  }

  get sexo() {
    return this.formulario.get('sexo');
  }

  seleccionarSexo(valor: 'hombre' | 'mujer'): void {
    const control = this.formulario.get('sexo');
    control?.setValue(valor);
    control?.markAsTouched();
    control?.markAsDirty();
  }

  async guardarPerfilUsuario() {
    if (this.formulario.invalid) {
      this.mostrarToast('Completa los datos obligatorios', 'danger');
      return;
    }

    if (!this.usuarioActual) {
      this.mostrarToast('No hay sesion activa, inicia sesion nuevamente', 'danger');
      this.router.navigate(['/login']);
      return;
    }

    this.cargando = true;

    try {
      const loading = await this.loadingController.create({
        message: 'Guardando datos...'
      });
      await loading.present();

      const { nombre, telefono, documento, sexo } = this.formulario.value;

      await this.autenticacion.registrarComoUsuario(this.usuarioActual.uid, {
        nombre,
        telefono,
        documento,
        sexo,
      });

      this.autenticacion.establecerModoIngreso('usuario');

      await loading.dismiss();
      this.mostrarToast('Perfil guardado correctamente', 'success');
      this.router.navigate(['/home']);
    } catch (error: any) {
      this.mostrarToast(error, 'danger');
    } finally {
      this.cargando = false;
    }
  }

  irAAtras() {
    this.router.navigate(['/registro']);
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
