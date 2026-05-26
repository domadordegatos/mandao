import { Injectable } from '@angular/core';
import { CanActivate, Router } from '@angular/router';
import { AutenticacionService } from '../services/autenticacion.service';

@Injectable({
  providedIn: 'root'
})
export class AutenticadoGuard implements CanActivate {

  constructor(
    private autenticacion: AutenticacionService,
    private router: Router
  ) {}

  async canActivate(): Promise<boolean> {
    const usuario = await this.autenticacion.obtenerUsuarioActual();

    if (usuario) {
      return true;
    }

    this.router.navigate(['/login']);
    return false;
  }
}
