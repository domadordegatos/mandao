import { Injectable } from '@angular/core';
import { Auth, authState, createUserWithEmailAndPassword, sendEmailVerification, signInWithEmailAndPassword, signOut, signInWithPopup, signInWithRedirect, GoogleAuthProvider, updateEmail } from '@angular/fire/auth';
import { Firestore, doc, setDoc, getDoc } from '@angular/fire/firestore';
import { Observable, BehaviorSubject, firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';
import { Usuario, Repartidor } from '../models/usuario.model';

const SESSION_START_KEY = 'mandao_session_start_ms';
const SESSION_MAX_AGE_MS = 60 * 60 * 1000; // 1 hora
const MODO_INGRESO_KEY = 'mandao_modo_ingreso';
const CAMPOS_OBLIGATORIOS_USUARIO: Array<keyof Usuario> = ['nombre', 'telefono', 'documento', 'sexo'];
const CAMPOS_OBLIGATORIOS_REPARTIDOR: Array<keyof Usuario> = [
  'nombre',
  'telefono',
  'documento',
  'sexo',
  'placa',
  'fotoPerfil',
];

@Injectable({
  providedIn: 'root'
})
export class AutenticacionService {
  
  usuarioActual$ = authState(this.auth);
  usuarioActualFirestore$ = new BehaviorSubject<Usuario | null>(null);

  constructor(
    private auth: Auth,
    private firestore: Firestore
  ) {
    this.usuarioActual$.subscribe(async (authUser) => {
      if (authUser) {
        const sesionVigente = await this.validarVigenciaSesion();
        if (!sesionVigente) {
          return;
        }

        await this.asegurarUsuarioFirestore(authUser);
        const usuarioFirestore = await this.obtenerUsuarioFirestore(authUser.uid);
        this.usuarioActualFirestore$.next(usuarioFirestore);
      } else {
        this.limpiarMarcaSesion();
        this.usuarioActualFirestore$.next(null);
      }
    });
  }

  private marcarInicioSesion(): void {
    sessionStorage.setItem(SESSION_START_KEY, Date.now().toString());
  }

  private limpiarMarcaSesion(): void {
    sessionStorage.removeItem(SESSION_START_KEY);
  }

  establecerModoIngreso(modo: 'usuario' | 'repartidor'): void {
    sessionStorage.setItem(MODO_INGRESO_KEY, modo);
    localStorage.setItem(MODO_INGRESO_KEY, modo);
  }

  obtenerModoIngreso(): 'usuario' | 'repartidor' | null {
    const modo = sessionStorage.getItem(MODO_INGRESO_KEY) || localStorage.getItem(MODO_INGRESO_KEY);
    if (modo === 'usuario' || modo === 'repartidor') {
      return modo;
    }
    return null;
  }

  limpiarModoIngreso(): void {
    sessionStorage.removeItem(MODO_INGRESO_KEY);
    localStorage.removeItem(MODO_INGRESO_KEY);
  }

  private async validarVigenciaSesion(): Promise<boolean> {
    const inicioMs = Number(sessionStorage.getItem(SESSION_START_KEY) || 0);

    if (!inicioMs) {
      this.marcarInicioSesion();
      return true;
    }

    const expirada = Date.now() - inicioMs > SESSION_MAX_AGE_MS;
    if (!expirada) {
      return true;
    }

    await signOut(this.auth);
    this.limpiarMarcaSesion();
    this.usuarioActualFirestore$.next(null);
    return false;
  }

  // Registro con correo y contraseña
  async registroConCorreo(correo: string, contraseña: string): Promise<any> {
    try {
      const credential = await createUserWithEmailAndPassword(this.auth, correo, contraseña);
      await sendEmailVerification(credential.user);
      
      // Crear documento de usuario en Firestore
      const usuarioNuevo: Omit<Usuario, 'uid'> = {
        correo: correo,
        tipo: 'usuario',
        perfilCompleto: false,
        estado: 'pendiente',
        creadoEn: new Date(),
        actualizadoEn: new Date()
      };
      
      await setDoc(doc(this.firestore, `usuarios/${credential.user.uid}`), usuarioNuevo);
      
      return credential.user;
    } catch (error: any) {
      throw this.procesarErrorAuth(error);
    }
  }

  // Login con correo y contraseña
  async loginConCorreo(correo: string, contraseña: string): Promise<any> {
    try {
      const credential = await signInWithEmailAndPassword(this.auth, correo, contraseña);

      if (!credential.user.emailVerified) {
        await signOut(this.auth);
        throw { code: 'auth/email-not-verified' };
      }

      this.marcarInicioSesion();

      return credential.user;
    } catch (error: any) {
      throw this.procesarErrorAuth(error);
    }
  }

  // Google Login/Signup (Web)
  async loginConGoogle(): Promise<any> {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      const result = await signInWithPopup(this.auth, provider);
      await this.asegurarUsuarioFirestore(result.user);
      this.marcarInicioSesion();
      return result.user;
    } catch (error: any) {
      const code = error?.code || '';

      // Fallback para navegadores que bloquean popup (COOP/window.closed)
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        await signInWithRedirect(this.auth, provider);
        return null;
      }

      throw this.procesarErrorAuth(error);
    }
  }

  // Registro con Google (usa el mismo flujo y crea usuario si no existe)
  async registrarConGoogle(): Promise<any> {
    return this.loginConGoogle();
  }

  // Logout
  async logout(): Promise<void> {
    await signOut(this.auth);
    this.limpiarMarcaSesion();
    this.limpiarModoIngreso();
  }

  // Obtener usuario de Firestore
  async obtenerUsuarioFirestore(uid: string): Promise<Usuario | null> {
    try {
      const docRef = doc(this.firestore, `usuarios/${uid}`);
      const docSnap = await getDoc(docRef);
      
      if (docSnap.exists()) {
        return { uid: docSnap.id, ...docSnap.data() } as Usuario;
      }
      return null;
    } catch (error) {
      console.error('Error al obtener usuario:', error);
      return null;
    }
  }

  // Actualizar perfil de usuario
  async actualizarPerfil(uid: string, datos: Partial<Usuario>): Promise<void> {
    try {
      const docRef = doc(this.firestore, `usuarios/${uid}`);
      
      const actualizacion = {
        ...datos,
        actualizadoEn: new Date()
      };
      
      await setDoc(docRef, actualizacion, { merge: true });
      
      // Recargar usuario en BehaviorSubject
      const usuarioActualizado = await this.obtenerUsuarioFirestore(uid);
      if (usuarioActualizado) {
        this.usuarioActualFirestore$.next(usuarioActualizado);
      }
    } catch (error) {
      console.error('Error al actualizar perfil:', error);
      throw error;
    }
  }

  // Resolver ruta inicial segun estado/perfil del usuario
  async obtenerRutaPostLogin(): Promise<string> {
    const usuario = await this.obtenerUsuarioActual();
    return this.calcularRutaPostLogin(usuario);
  }

  calcularRutaPostLogin(usuario: Usuario | null): string {
    if (!usuario) {
      return '/login';
    }

    if (usuario.estado === 'bloqueado') {
      return '/login';
    }

    const modo = this.obtenerModoIngreso();
    if (!modo) {
      return '/registro';
    }

    if (modo === 'usuario') {
      if (this.requiereCompletarPerfil(usuario, 'usuario')) {
        return '/registro-usuario';
      }
      return '/home';
    }

    return this.obtenerRutaParaModoRepartidor(usuario);
  }

  esPerfilUsuarioCompleto(usuario: Usuario | null): boolean {
    return this.obtenerCamposFaltantesPerfil(usuario, 'usuario').length === 0;
  }

  esPerfilRepartidorCompleto(usuario: Usuario | null): boolean {
    return this.obtenerCamposFaltantesPerfil(usuario, 'repartidor').length === 0;
  }

  obtenerCamposFaltantesPerfil(
    usuario: Usuario | null,
    modo: 'usuario' | 'repartidor'
  ): Array<keyof Usuario> {
    if (!usuario) {
      return modo === 'usuario' ? [...CAMPOS_OBLIGATORIOS_USUARIO] : [...CAMPOS_OBLIGATORIOS_REPARTIDOR];
    }

    const campos = modo === 'usuario' ? CAMPOS_OBLIGATORIOS_USUARIO : CAMPOS_OBLIGATORIOS_REPARTIDOR;
    return campos.filter((campo) => {
      const valor = usuario[campo];
      if (typeof valor === 'string') {
        return valor.trim().length === 0;
      }
      return valor === undefined || valor === null;
    });
  }

  requiereCompletarPerfil(usuario: Usuario | null, modo: 'usuario' | 'repartidor'): boolean {
    return this.obtenerCamposFaltantesPerfil(usuario, modo).length > 0;
  }

  obtenerRutaParaModoRepartidor(usuario: Usuario | null): string {
    if (!usuario) {
      return '/login';
    }

    if (this.requiereCompletarPerfil(usuario, 'repartidor') || !usuario.perfilCompleto) {
      return '/registro-repartidor';
    }

    if (usuario.estado === 'pendiente') {
      return '/perfil-pendiente';
    }

    if (usuario.estado === 'rechazado') {
      return '/solicitud-rechazada';
    }

    if (usuario.estado === 'bloqueado') {
      return '/login';
    }

    return '/home';
  }

  // Marcar usuario como futuro repartidor (antes de llenar el formulario)
  async marcarComoFuturoRepartidor(uid: string): Promise<void> {
    const docRef = doc(this.firestore, `usuarios/${uid}`);
    await setDoc(docRef, { tipo: 'repartidor', perfilCompleto: false, estado: 'pendiente', actualizadoEn: new Date() }, { merge: true });
  }

  // Confirmar usuario regular
  async confirmarComoUsuario(uid: string): Promise<void> {
    const docRef = doc(this.firestore, `usuarios/${uid}`);
    const actual = await this.obtenerUsuarioFirestore(uid);

    if (actual?.tipo === 'repartidor') {
      // Si ya tiene perfil de repartidor, no se modifica su estado de aprobacion.
      await setDoc(docRef, { actualizadoEn: new Date() }, { merge: true });
      return;
    }

    await setDoc(docRef, { tipo: 'usuario', perfilCompleto: true, estado: 'activo', actualizadoEn: new Date() }, { merge: true });
  }

  // Registrar/actualizar perfil como usuario particular
  async registrarComoUsuario(uid: string, datos: Partial<Usuario>): Promise<void> {
    const docRef = doc(this.firestore, `usuarios/${uid}`);
    const actual = await this.obtenerUsuarioFirestore(uid);

    if (actual?.tipo === 'repartidor') {
      await setDoc(docRef, {
        ...datos,
        actualizadoEn: new Date()
      }, { merge: true });
      return;
    }

    await setDoc(docRef, {
      tipo: 'usuario',
      perfilCompleto: !this.requiereCompletarPerfil({ uid, correo: actual?.correo ?? '', tipo: 'usuario', estado: 'activo', creadoEn: new Date(), actualizadoEn: new Date(), ...actual, ...datos }, 'usuario'),
      estado: 'activo',
      ...datos,
      actualizadoEn: new Date()
    }, { merge: true });
  }

  async actualizarCorreoAutenticacion(nuevoCorreo: string): Promise<void> {
    const user = this.auth.currentUser;
    if (!user) {
      throw 'No hay una sesion activa para actualizar el correo.';
    }

    if ((user.email || '').toLowerCase() === nuevoCorreo.toLowerCase()) {
      return;
    }

    try {
      await updateEmail(user, nuevoCorreo);
      await sendEmailVerification(user);
    } catch (error: any) {
      throw this.procesarErrorAuth(error);
    }
  }

  // Registrar como repartidor
  async registrarComoRepartidor(uid: string, datos: Partial<Repartidor>): Promise<void> {
    try {
      const docRef = doc(this.firestore, `usuarios/${uid}`);
      
      const repartidor: Partial<Usuario> = {
        tipo: 'repartidor',
        perfilCompleto: false,
        estado: 'pendiente',
        ...datos,
        actualizadoEn: new Date()
      };

      repartidor.perfilCompleto = !this.requiereCompletarPerfil(
        {
          uid,
          correo: '',
          tipo: 'repartidor',
          estado: 'pendiente',
          creadoEn: new Date(),
          actualizadoEn: new Date(),
          ...datos,
        },
        'repartidor'
      );
      
      await setDoc(docRef, repartidor, { merge: true });
      
      // Agregar a colección de repartidores
      const docRepartidor = doc(this.firestore, `repartidores/${uid}`);
      await setDoc(docRepartidor, repartidor, { merge: true });
      
      // Recargar usuario
      const usuarioActualizado = await this.obtenerUsuarioFirestore(uid);
      if (usuarioActualizado) {
        this.usuarioActualFirestore$.next(usuarioActualizado);
      }
    } catch (error) {
      console.error('Error al registrar como repartidor:', error);
      throw error;
    }
  }

  private async asegurarUsuarioFirestore(authUser: any): Promise<void> {
    const usuarioExiste = await this.obtenerUsuarioFirestore(authUser.uid);
    if (usuarioExiste) {
      return;
    }

    const usuarioNuevo: Omit<Usuario, 'uid'> = {
      correo: authUser.email || '',
      nombre: authUser.displayName || '',
      fotoPerfil: authUser.photoURL || '',
      tipo: 'usuario',
      perfilCompleto: false,
      estado: 'pendiente',
      creadoEn: new Date(),
      actualizadoEn: new Date()
    };

    await setDoc(doc(this.firestore, `usuarios/${authUser.uid}`), usuarioNuevo);
  }

  // Procesar errores de autenticación
  private procesarErrorAuth(error: any): string {
    const errorCode = error.code || '';
    
    const mensajes: { [key: string]: string } = {
      'auth/email-already-in-use': 'Este correo ya está registrado',
      'auth/invalid-email': 'Correo inválido',
      'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres',
      'auth/user-not-found': 'Usuario no encontrado',
      'auth/wrong-password': 'Contraseña incorrecta',
      'auth/user-disabled': 'Usuario deshabilitado',
      'auth/operation-not-allowed': 'Operación no permitida',
      'auth/too-many-requests': 'Demasiados intentos de inicio de sesión. Intenta más tarde',
      'auth/email-not-verified': 'Debes verificar tu correo antes de iniciar sesión. Revisa tu bandeja de entrada.',
      'auth/requires-recent-login': 'Por seguridad debes volver a iniciar sesion para cambiar el correo.',
      'auth/invalid-credential': 'La sesion actual no permite actualizar el correo. Inicia sesion de nuevo.',
      'auth/popup-blocked': 'El navegador bloqueó la ventana de Google. Se intentará por redirección.',
      'auth/popup-closed-by-user': 'Se cerró la ventana de Google antes de terminar.',
      'auth/cancelled-popup-request': 'Se canceló la solicitud de autenticación con Google.',
      'auth/unauthorized-domain': 'Dominio no autorizado en Firebase Authentication.',
      'auth/account-exists-with-different-credential': 'Este correo ya existe con otro método de inicio de sesión.',
    };
    
    return mensajes[errorCode] || 'Error de autenticación. Intenta de nuevo.';
  }

  // Obtener usuario actual
  async obtenerUsuarioActual(): Promise<Usuario | null> {
    const usuarioActual = this.auth.currentUser;
    if (usuarioActual) {
      return this.obtenerUsuarioFirestore(usuarioActual.uid);
    }

    // En recargas, Firebase puede tardar un instante en restaurar la sesion.
    const usuarioRestaurado = await firstValueFrom(authState(this.auth).pipe(take(1)));
    if (usuarioRestaurado) {
      return this.obtenerUsuarioFirestore(usuarioRestaurado.uid);
    }

    return null;
  }

  // Verificar si usuario está autenticado
  estaAutenticado(): Observable<boolean> {
    return new Observable(observer => {
      this.usuarioActual$.subscribe(user => {
        observer.next(!!user);
      });
    });
  }
}
