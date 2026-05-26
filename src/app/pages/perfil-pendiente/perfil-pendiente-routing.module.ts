import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { PerfilPendientePage } from './perfil-pendiente.page';

const routes: Routes = [
  {
    path: '',
    component: PerfilPendientePage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class PerfilPendientePageRoutingModule { }
