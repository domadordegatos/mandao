import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AutenticacionService } from '../../services/autenticacion.service';
import { ToastController, LoadingController, AlertController } from '@ionic/angular';

@Component({
  selector: 'app-registro-repartidor',
  templateUrl: './registro-repartidor.page.html',
  styleUrls: ['./registro-repartidor.page.scss'],
})
export class RegistroRepartidorPage implements OnInit {

  formulario!: FormGroup;
  cargando = false;
  fotoPerfil: string | null = null;
  usuarioActual: any = null;

  constructor(
    private formBuilder: FormBuilder,
    private autenticacion: AutenticacionService,
    private router: Router,
    private toastController: ToastController,
    private loadingController: LoadingController,
    private alertController: AlertController
  ) {}

  ngOnInit() {
    this.obtenerUsuarioActual();
    this.inicializarFormulario();
  }

  async obtenerUsuarioActual() {
    this.usuarioActual = await this.autenticacion.obtenerUsuarioActual();

    if (this.usuarioActual) {
      this.formulario?.patchValue({
        nombre: this.usuarioActual.nombre || '',
        telefono: this.usuarioActual.telefono || '',
        placa: this.usuarioActual.placa || '',
        documento: this.usuarioActual.documento || '',
        sexo: this.usuarioActual.sexo || ''
      });

      if (this.usuarioActual.fotoPerfil) {
        this.fotoPerfil = this.usuarioActual.fotoPerfil;
      }
    }
  }

  inicializarFormulario() {
    this.formulario = this.formBuilder.group({
      nombre: ['', [Validators.required, Validators.minLength(3)]],
      telefono: ['', [Validators.required, Validators.pattern(/^\d{10,}$/)]],
      placa: ['', [Validators.required, Validators.maxLength(6), Validators.pattern(/^[a-zA-Z0-9]{1,6}$/)]],
      documento: ['', [Validators.required]],
      sexo: ['', [Validators.required]],
    });
  }

  get nombre() {
    return this.formulario.get('nombre');
  }

  get telefono() {
    return this.formulario.get('telefono');
  }

  get placa() {
    return this.formulario.get('placa');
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

  normalizarPlaca(event: Event) {
    const input = event.target as HTMLInputElement;
    const valor = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    this.formulario.get('placa')?.setValue(valor, { emitEvent: false });
    input.value = valor;
  }

  async seleccionarFotoPerfil() {
    const alert = await this.alertController.create({
      header: 'Foto de Perfil',
      message: 'Elige una opcion',
      buttons: [
        {
          text: 'Camara',
          handler: () => this.tomarFoto()
        },
        {
          text: 'Galeria',
          handler: () => this.seleccionarDelGaleria()
        },
        {
          text: 'Cancelar',
          role: 'cancel'
        }
      ]
    });
    await alert.present();
  }

  async tomarFoto() {
    this.seleccionarArchivo(true);
  }

  async seleccionarDelGaleria() {
    this.seleccionarArchivo(false);
  }

  private seleccionarArchivo(desdeCamara: boolean) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';

    if (desdeCamara) {
      input.setAttribute('capture', 'environment');
    }

    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        this.fotoPerfil = typeof reader.result === 'string' ? reader.result : null;
      };
      reader.onerror = () => {
        this.mostrarToast('Error al leer la imagen seleccionada', 'danger');
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }

  async guardarPerfilRepartidor() {
    if (this.formulario.invalid) {
      this.mostrarToast('Por favor completa todos los campos', 'danger');
      return;
    }

    if (!this.fotoPerfil) {
      this.mostrarToast('Debes cargar una foto de perfil para enviar la solicitud', 'danger');
      return;
    }

    this.cargando = true;

    try {
      const loading = await this.loadingController.create({
        message: 'Guardando datos...'
      });
      await loading.present();

      const { nombre, telefono, placa, documento, sexo } = this.formulario.value;

      const datosRepartidor: Partial<any> = {
        nombre,
        telefono,
        placa,
        documento,
        sexo,
        fotoPerfil: this.fotoPerfil,
        estado: 'pendiente' as const,
        actualizadoEn: new Date()
      };

      if (this.usuarioActual) {
        await this.autenticacion.registrarComoRepartidor(
          this.usuarioActual.uid,
          datosRepartidor
        );

        await loading.dismiss();
        this.mostrarToast(
          'Datos guardados. Tu solicitud está pendiente de aprobación.',
          'success'
        );

        setTimeout(() => {
          this.router.navigate(['/perfil-pendiente']);
        }, 2000);
      }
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
