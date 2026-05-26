import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';
import { HomePage } from './home/home.page';
import { AutenticadoGuard } from './guards/autenticado.guard';
import { AprobadoGuard } from './guards/aprobado.guard';

const routes: Routes = [
  {
    path: 'login',
    loadChildren: () => import('./pages/login/login.module').then(m => m.LoginPageModule)
  },
  {
    path: 'registro',
    loadChildren: () => import('./pages/registro/registro.module').then(m => m.RegistroPageModule)
  },
  {
    path: 'registro-repartidor',
    loadChildren: () => import('./pages/registro-repartidor/registro-repartidor.module').then(m => m.RegistroRepartidorPageModule),
    canActivate: [AutenticadoGuard]
  },
  {
    path: 'registro-usuario',
    loadChildren: () => import('./pages/registro-usuario/registro-usuario.module').then(m => m.RegistroUsuarioPageModule),
    canActivate: [AutenticadoGuard]
  },
  {
    path: 'perfil-pendiente',
    loadChildren: () => import('./pages/perfil-pendiente/perfil-pendiente.module').then(m => m.PerfilPendientePageModule),
    canActivate: [AutenticadoGuard]
  },
  {
    path: 'home',
    component: HomePage,
    canActivate: [AutenticadoGuard, AprobadoGuard]
  },
  {
    path: '',
    redirectTo: 'home',
    pathMatch: 'full'
  },
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules })
  ],
  exports: [RouterModule]
})
export class AppRoutingModule { }
