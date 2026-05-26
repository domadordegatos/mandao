import { Injectable } from '@angular/core';
import { CanActivate, Router } from '@angular/router';
import { AutenticacionService } from '../services/autenticacion.service';

@Injectable({
  providedIn: 'root'
})
export class AprobadoGuard implements CanActivate {

  constructor(
    private autenticacion: AutenticacionService,
    private router: Router
  ) {}

  async canActivate(): Promise<boolean> {
    const usuario = await this.autenticacion.obtenerUsuarioActual();

    if (!usuario) {
      this.router.navigate(['/login']);
      return false;
    }

    if (usuario.estado === 'bloqueado') {
      this.router.navigate(['/login']);
      return false;
    }

    const modo = this.autenticacion.obtenerModoIngreso() ?? 'usuario';
    if (modo === 'repartidor') {
      const ruta = this.autenticacion.obtenerRutaParaModoRepartidor(usuario);
      if (ruta !== '/home') {
        this.router.navigate([ruta]);
        return false;
      }
      return true;
    }

    if (this.autenticacion.requiereCompletarPerfil(usuario, 'usuario')) {
      this.router.navigate(['/registro-usuario']);
      return false;
    }

    return true;
  }
}
