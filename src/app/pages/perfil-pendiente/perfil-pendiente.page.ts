import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AutenticacionService } from '../../services/autenticacion.service';
import { Usuario } from '../../models/usuario.model';

@Component({
  selector: 'app-perfil-pendiente',
  templateUrl: './perfil-pendiente.page.html',
  styleUrls: ['./perfil-pendiente.page.scss'],
})
export class PerfilPendientePage implements OnInit {

  usuario: Usuario | null = null;

  constructor(
    private autenticacion: AutenticacionService,
    private router: Router
  ) {}

  ngOnInit() {
    this.obtenerUsuario();
  }

  async obtenerUsuario() {
    this.usuario = await this.autenticacion.obtenerUsuarioActual();
    const ruta = this.autenticacion.obtenerRutaParaModoRepartidor(this.usuario);

    if (ruta !== '/perfil-pendiente') {
      this.router.navigate([ruta]);
    }
  }

  async logout() {
    await this.autenticacion.logout();
    this.router.navigate(['/login']);
  }
}
