// Router por hash + guardia de acceso (pantallas con datos personales requieren sesión).
// Cada ruta indica qué roles la ven: usuario = paciente, recepcionista = recibe los SOS y los canaliza,
// doctor = atiende, admin = supervisa.
import { isAuthenticated, getSession, logout } from './services/auth.js';
import { subscribe, getState } from './services/store.js';
import * as login from './screens/login.js';
import * as dispositivo from './screens/dispositivo.js';
import * as historial from './screens/historial.js';
import * as doctor from './screens/doctor.js';
import * as recepcion from './screens/recepcion.js';
import * as consultas from './screens/consultas.js';
import * as cuenta from './screens/cuenta.js';
import * as monitor from './services/monitor.js';
import * as sim from './services/wearableSim.js';
import * as gyro from './services/gyro.js';
import * as alertWatcher from './services/alertWatcher.js';
import * as relojEnVivo from './services/relojEnVivo.js';
import * as caidas from './services/caidas.js';
import * as sosPaciente from './services/sosPaciente.js';
import { abrirCaida } from './screens/caida.js';
import { enLinea } from './models/lectura.js';

const PACIENTE = ['usuario', 'admin'], TODOS = ['usuario', 'admin', 'doctor', 'recepcionista'];
const routes = {
  '/login':       { screen: login, public: true },
  // Mi reloj es la pantalla principal del paciente (pulso en vivo, signos, actividad, doctor y SOS)
  '/dispositivo': { screen: dispositivo, title: 'Mi reloj',   roles: PACIENTE, icon: 'M8 2h8l1 4v12l-1 4H8l-1-4V6zM12 9v3l2 2', sinTitulo: true },
  '/historial':   { screen: historial,   title: 'Historial',  roles: PACIENTE, icon: 'M4 19V9M10 19V5M16 19v-7M22 19H2' },
  '/doctor':      { screen: doctor,      title: 'Doctor',     roles: ['usuario'], icon: 'M4 5h16v11H9l-5 4z' },
  '/recepcion':   { screen: recepcion,   title: 'Recepción',  roles: ['recepcionista', 'admin'], icon: 'M12 3l9 4-9 4-9-4zM5 10v5c0 2 3 4 7 4s7-2 7-4v-5' },
  '/consultas':   { screen: consultas,   title: 'Consultas',  roles: ['doctor', 'admin'], icon: 'M4 4h16v16H4zM4 13h5l1 2h4l1-2h5' },
  '/cuenta':      { screen: cuenta,      title: 'Cuenta',     roles: TODOS, icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6' }
};
// Estado del reloj Pixel Watch en el encabezado del paciente
const chipReloj = ({ reloj }) => (!reloj.cargado ? ['', 'Conectando…'] : reloj.ultima && enLinea(reloj.ultima) ? ['connected', 'Reloj en línea'] : ['error', reloj.ultima ? 'Reloj sin señal' : 'Sin reloj']);
const INICIO = { doctor: '/consultas', recepcionista: '/recepcion', admin: '/consultas' };
const inicioDe = (rol) => INICIO[rol] ?? '/dispositivo';

let cleanup = null, unsubscribe = null;

export function startRouter(root) {
  const go = () => {
    cleanup?.(); unsubscribe?.();
    const [actual, query = ''] = location.hash.slice(1).split('?');
    const rol = isAuthenticated() ? getSession().user.rol : null;
    let path = actual || (rol ? inicioDe(rol) : '/login');
    if (!routes[path]) path = rol ? inicioDe(rol) : '/login';
    if (!routes[path].public && !rol) path = '/login';
    if (routes[path].public && rol) path = inicioDe(rol);
    if (!routes[path].public && !routes[path].roles.includes(rol)) path = inicioDe(rol);   // ruta de otro rol
    if (actual !== path) { location.hash = path; return; }
    render(root, path, new URLSearchParams(query));
  };
  window.addEventListener('hashchange', go);
  go();
}

function render(root, path, params) {
  const r = routes[path];
  if (r.public) {
    alertWatcher.stop(); relojEnVivo.stop(); caidas.stop(); sosPaciente.stop();
    root.innerHTML = '<main class="screen auth"></main>';
    cleanup = r.screen.mount(root.querySelector('main'));
    return;
  }
  const user = getSession().user;
  if (user.rol === 'usuario') {
    alertWatcher.start();
    relojEnVivo.start();                 // lecturas del Pixel Watch, para todas las pantallas
    caidas.start(abrirCaida);            // sensores del teléfono siempre activos: detección de caídas
    sosPaciente.start();                 // avisos de cómo va su SOS: recepción → doctor de turno → atendido
  }
  root.innerHTML = `
    <header class="top ${r.sinTitulo && user.rol === 'usuario' ? 'solo-chip' : ''}">
      <h1>${r.sinTitulo && user.rol === 'usuario' ? '<span class="logo">SafeMotion</span>' : r.title}</h1>
      <span class="chip" id="chip"></span>
    </header>
    <main class="screen" id="view"></main>
    <nav class="tabs" aria-label="Navegación principal">
      ${Object.entries(routes).filter(([, v]) => !v.public && v.roles.includes(user.rol)).map(([p, v]) => `
        <a href="#${p}" class="${p === path ? 'on' : ''}" aria-label="${v.title}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${v.icon}"/></svg><span>${v.title}</span>
        </a>`).join('')}
    </nav>`;
  const chip = root.querySelector('#chip');
  const paint = () => { const [s, t] = chipReloj(getState()); chip.textContent = t; chip.dataset.s = s; };
  if (user.rol === 'doctor' || user.rol === 'recepcionista') chip.textContent = user.nombre;   // el personal no usa wearable
  else { paint(); unsubscribe = subscribe((k) => k === 'reloj' && paint()); }
  cleanup = r.screen.mount(root.querySelector('#view'), {
    user, params,
    logout: () => { monitor.stop(); sim.stop(); gyro.stop(); alertWatcher.stop(); relojEnVivo.stop(); caidas.stop(); sosPaciente.stop(); logout(); location.hash = '/login'; }
  });
}
