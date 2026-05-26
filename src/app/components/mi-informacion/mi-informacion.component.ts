import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { LoadingController, ToastController } from '@ionic/angular';
import { Usuario } from '../../models/usuario.model';
import { AutenticacionService } from '../../services/autenticacion.service';

@Component({
  selector: 'app-mi-informacion',
  templateUrl: './mi-informacion.component.html',
  styleUrls: ['./mi-informacion.component.scss']
})
export class MiInformacionComponent implements OnChanges {
  @Input() usuario: Usuario | null = null;
  @Output() cerrar = new EventEmitter<void>();
  @Output() actualizado = new EventEmitter<void>();

  formulario!: FormGroup;
  cargando = false;
  fotoPerfil: string | null = null;

  constructor(
    private formBuilder: FormBuilder,
    private autenticacionService: AutenticacionService,
    private toastController: ToastController,
    private loadingController: LoadingController
  ) {
    this.formulario = this.formBuilder.group({
      correo: ['', [Validators.required, Validators.email]],
      telefono: ['', [Validators.required, Validators.pattern(/^\d{10,}$/)]],
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['usuario'] && this.usuario) {
      this.formulario.patchValue({
        correo: this.usuario.correo || '',
        telefono: this.usuario.telefono || ''
      });
      this.fotoPerfil = this.usuario.fotoPerfil || null;
    }
  }

  get correo() {
    return this.formulario.get('correo');
  }

  get telefono() {
    return this.formulario.get('telefono');
  }

  obtenerTexto(valor: any): string {
    if (valor === undefined || valor === null || valor === '') {
      return 'No registrado';
    }
    return String(valor);
  }

  obtenerFechaCreacion(): string {
    if (!this.usuario?.creadoEn) {
      return 'No registrada';
    }

    const creadoEn: any = this.usuario.creadoEn as any;

    if (typeof creadoEn?.toDate === 'function') {
      return creadoEn.toDate().toLocaleString('es-CO');
    }

    const fecha = new Date(creadoEn);
    if (Number.isNaN(fecha.getTime())) {
      return 'No registrada';
    }

    return fecha.toLocaleString('es-CO');
  }

  seleccionarFotoPerfil() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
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
        this.mostrarToast('No se pudo leer la imagen', 'danger');
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }

  async guardarCambios() {
    if (!this.usuario) {
      this.mostrarToast('No hay usuario activo', 'danger');
      return;
    }

    if (this.formulario.invalid) {
      this.mostrarToast('Completa correo y celular validos', 'danger');
      return;
    }

    this.cargando = true;
    const loading = await this.loadingController.create({ message: 'Guardando cambios...' });
    await loading.present();

    try {
      const { correo, telefono } = this.formulario.value;

      await this.autenticacionService.actualizarCorreoAutenticacion(correo);
      await this.autenticacionService.actualizarPerfil(this.usuario.uid, {
        correo,
        telefono,
        fotoPerfil: this.fotoPerfil || '',
      });

      await loading.dismiss();
      this.mostrarToast('Informacion actualizada correctamente', 'success');
      this.actualizado.emit();
    } catch (error: any) {
      await loading.dismiss();
      this.mostrarToast(typeof error === 'string' ? error : 'No se pudieron guardar los cambios', 'danger');
    } finally {
      this.cargando = false;
    }
  }

  cerrarPanel() {
    this.cerrar.emit();
  }

  private async mostrarToast(mensaje: string, color: string) {
    const toast = await this.toastController.create({
      message: mensaje,
      duration: 3000,
      color,
      position: 'top'
    });
    toast.present();
  }
}
