import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';

import { PerfilPendientePageRoutingModule } from './perfil-pendiente-routing.module';
import { PerfilPendientePage } from './perfil-pendiente.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    PerfilPendientePageRoutingModule
  ],
  declarations: [
    PerfilPendientePage
  ]
})
export class PerfilPendientePageModule { }
