import { measurementsDao } from '../services/db.js';
import { enviarPendientes } from '../services/sync.js';
import { subscribe } from '../services/store.js';
import { getSession } from '../services/auth.js';
import { MSG } from '../config.js';
import { fmt, fmtDate, esc } from '../util.js';
import { escucharLecturas } from '../services/lecturasNube.js';
import { fuenteTexto, signosTexto, actividadTexto } from '../models/lectura.js';

const resumen = (m) => [
  m.wearable && `FC ${m.wearable.heartRate ?? '--'} · SpO₂ ${m.wearable.spo2 ?? '--'} · ${m.wearable.temperature ?? '--'} °C`,
  m.gyroscope && `Gir. X ${fmt(m.gyroscope.x)} Y ${fmt(m.gyroscope.y)} Z ${fmt(m.gyroscope.z)}`,
  m.activity && m.gyroscope && m.activity,
  m.phoneSteps != null && `${m.phoneSteps} pasos`
].filter(Boolean).join(' · ');

const etiqueta = (m) => m.synced ? ['ok', 'Enviada'] : m.error ? ['bad', 'Rechazada'] : ['', 'Pendiente'];

// Práctica 12: con 1 000 lecturas, dibujar la lista completa bloqueaba la pantalla (tareas de hasta 126 ms) y se
// repetía en cada ciclo del monitoreo. Ahora se dibujan las 100 más recientes y "Mostrar más" agrega otras 100.
export const PAGINA = 100;

export function mount(el) {
  el.innerHTML = `
    <h2 class="seccion">Guardadas en la base (reloj y teléfono)</h2>
    <ul class="list lista-nube" id="nube"><li class="muted">Cargando…</li></ul>
    <h2 class="seccion">En este teléfono</h2>
    <button class="btn" id="sync">Enviar pendientes</button>
    <p class="muted small" id="msg" aria-live="polite"></p>
    <ul class="list" id="ls"></ul>
    <button class="btn ghost" id="mas" type="button" hidden></button>`;
  const ls = el.querySelector('#ls'), msg = el.querySelector('#msg'), mas = el.querySelector('#mas');
  let visibles = PAGINA, todas = [];
  const item = (m) => {
    const [cls, txt] = etiqueta(m);
    return `
      <li><div><b>${fmtDate(m.timestamp)}</b>
        <span class="muted small">${esc(m.source)} · ${esc(resumen(m))}</span>
        ${m.error ? `<span class="error small">${esc(m.error)}</span>` : ''}</div>
        <span class="tag ${cls}">${txt}</span>
        <button class="del" data-id="${m.id}" aria-label="Eliminar lectura">×</button></li>`;
  };
  const boton = () => {
    const restantes = todas.length - Math.min(visibles, todas.length);
    mas.hidden = restantes <= 0;
    mas.textContent = `Mostrar ${Math.min(PAGINA, restantes)} más (${restantes} restantes)`;
  };
  // "Mostrar más" solo agrega la página nueva al final (no vuelve a dibujar las que ya están en pantalla)
  mas.addEventListener('click', () => {
    ls.insertAdjacentHTML('beforeend', todas.slice(visibles, visibles + PAGINA).map(item).join(''));
    visibles += PAGINA;
    boton();
  });
  const load = async () => {
    todas = await measurementsDao.obtenerTodos(getSession()?.user.id);   // solo las del usuario en sesión (D-01)
    const all = todas.slice(0, visibles);
    boton();
    ls.innerHTML = all.length ? all.map(item).join('')
      : '<li class="muted">Aún no hay lecturas. Guarda una desde Wearable o inicia el monitoreo.</li>';
  };
  ls.addEventListener('click', async (e) => {
    const id = e.target.dataset?.id; if (!id) return;
    try { await measurementsDao.eliminar(id); } catch { msg.textContent = 'No se pudo eliminar la lectura.'; msg.className = 'error small'; }
    load();
  });
  el.querySelector('#sync').addEventListener('click', async () => {
    msg.textContent = MSG.loading; msg.className = 'muted small';
    try {
      const r = await enviarPendientes();
      msg.textContent = r.total ? `${r.enviadas} enviada(s), ${r.rechazadas} rechazada(s).` : 'No hay lecturas pendientes.';
    } catch { msg.textContent = MSG.error; msg.className = 'error small'; }
    load();
  });
  // Lo que ya está en la base, en vivo: incluye las lecturas del reloj Pixel Watch, que no pasan por este teléfono.
  const nube = el.querySelector('#nube');
  const offNube = escucharLecturas({
    limite: 20,
    alCambiar: (lista) => {
      nube.innerHTML = lista.length ? lista.map((m) => `
        <li><div><b>${fmtDate(m.fechaCaptura ?? m.fecha)}</b>
          <span class="fuente">${esc(fuenteTexto(m))}</span>
          <span class="muted small">${esc(signosTexto(m))}${actividadTexto(m) ? ' · ' + esc(actividadTexto(m)) : ''}</span>
          ${m.alertas?.length ? `<span class="error small">${esc(m.alertas.join(', '))}</span>` : ''}</div>
          <span class="tag ok">En la base</span></li>`).join('')
        : '<li class="muted">Todavía no hay lecturas guardadas.</li>';
    },
    alError: () => { nube.innerHTML = '<li class="error small">No se pudieron consultar las lecturas guardadas.</li>'; }
  });
  load();
  const off = subscribe((k) => k === 'monitor' && load());
  return () => { off(); offNube(); };
}
