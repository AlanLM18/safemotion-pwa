// Mi cuenta: perfil del usuario, su reloj (paciente), accesos frecuentes, ayuda en emergencias y cierre de sesión.
// Sin datos técnicos (UID, proyecto, base de datos): el usuario final no los necesita.
import { esc } from '../util.js';
import { getState, subscribe } from '../services/store.js';
import { enLinea, antiguedadMs, haceTexto } from '../models/lectura.js';
import { icono, ICONOS } from '../ui/graficas.js';
import { iniciales } from './dispositivo.js';

const ROL = { usuario: 'Paciente', doctor: 'Médico', recepcionista: 'Recepción', admin: 'Administrador' };

const opcion = ({ href, ico, color, titulo, detalle, id }) => `
  <${href ? `a href="${href}"` : `button type="button" id="${id}"`} class="opcion">
    <span class="burbuja ${color}">${icono(ico)}</span>
    <span class="opcion-txt"><strong>${titulo}</strong><small>${detalle}</small></span>
    ${icono(ICONOS.flecha, 'flecha')}
  </${href ? 'a' : 'button'}>`;

export function mount(el, { user, logout }) {
  const paciente = user.rol === 'usuario';
  const opciones = paciente ? [
    { href: '#/historial', ico: ICONOS.reporte, color: 'verde', titulo: 'Mis reportes de salud', detalle: 'Tu frecuencia cardiaca día por día' },
    { href: '#/doctor', ico: ICONOS.estetoscopio, color: 'azul', titulo: 'Mi doctor', detalle: 'Chatea con el médico de guardia' },
    { href: 'tel:911', ico: ICONOS.telefonoLlamar, color: 'roja', titulo: 'Emergencias 911', detalle: 'Llamada directa a servicios de emergencia' }
  ] : [
    { href: user.rol === 'recepcionista' ? '#/recepcion' : '#/consultas', ico: ICONOS.estetoscopio, color: 'azul', titulo: user.rol === 'recepcionista' ? 'Solicitudes SOS' : 'Mis pacientes', detalle: 'Ir a tu bandeja de trabajo' },
    { href: 'tel:911', ico: ICONOS.telefonoLlamar, color: 'roja', titulo: 'Emergencias 911', detalle: 'Llamada directa a servicios de emergencia' }
  ];

  el.innerHTML = `
    <section class="perfil">
      <div class="avatar grande">${esc(iniciales(user.nombre))}</div>
      <h2>${esc(user.nombre)}</h2>
      <span class="rol">${ROL[user.rol] ?? esc(user.rol)}</span>
    </section>

    ${paciente ? `<a class="card mi-dispositivo" href="#/dispositivo">
      <span class="burbuja morado">${icono(ICONOS.reloj)}</span>
      <span class="opcion-txt"><strong>Google Pixel Watch</strong><small id="r-estado">Buscando tu reloj…</small></span>
      <span class="bat-chip" id="r-bat"></span>
    </a>` : ''}

    <section class="opciones">${opciones.map(opcion).join('')}</section>

    <section class="opciones">
      ${opcion({ id: 'seguridad', ico: ICONOS.candado, color: 'gris', titulo: 'Seguridad', detalle: 'Entras con tu PIN de 4 dígitos' })}
      <p class="ayuda" id="ayuda-seg" hidden>Tu PIN es personal: no lo compartas. Después de 5 intentos fallidos el acceso se bloquea unos segundos para protegerte. Si olvidaste tu PIN, pídele uno nuevo a recepción.</p>
      ${opcion({ id: 'acerca', ico: ICONOS.info, color: 'gris', titulo: 'Acerca de SafeMotion AI', detalle: 'Versión 0.3.0' })}
      <p class="ayuda" id="ayuda-acerca" hidden>SafeMotion AI vigila tu pulso, tu actividad y posibles caídas con tu reloj, y te conecta con tu doctor. Si ocurre una caída tendrás 1 minuto para responder antes de que avisemos a recepción.</p>
    </section>

    <button class="btn salir" id="out">${icono(ICONOS.salir)} Cerrar sesión</button>`;
  const $ = (id) => el.querySelector('#' + id);
  $('seguridad').addEventListener('click', () => { $('ayuda-seg').hidden = !$('ayuda-seg').hidden; });
  $('acerca').addEventListener('click', () => { $('ayuda-acerca').hidden = !$('ayuda-acerca').hidden; });
  $('out').addEventListener('click', () => { if (confirm('¿Cerrar tu sesión en este teléfono?')) logout(); });

  if (!paciente) return () => {};
  const paint = () => {
    const m = getState().reloj.ultima;
    const vivo = !!m && enLinea(m);
    $('r-estado').textContent = vivo ? 'Conectado · enviando tu pulso' : m ? `Sin señal · última lectura ${haceTexto(antiguedadMs(m))}` : 'Abre SafeMotion en tu reloj para vincularlo';
    $('r-estado').className = vivo ? 'ok' : '';
    $('r-bat').textContent = m?.bateria != null ? `${m.bateria} %` : '';
  };
  paint();
  const timer = setInterval(paint, 5000);
  const off = subscribe((k) => k === 'reloj' && paint());
  return () => { off(); clearInterval(timer); };
}
