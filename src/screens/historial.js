// Historial del paciente con dos vistas:
//  - Reportes por día: el lote diario que arma el reloj Pixel Watch (análisis de la frecuencia cardiaca del día).
//  - Lecturas: las últimas lecturas guardadas en la base (en vivo) y, si las hay, las que esperan en este teléfono.
import { measurementsDao } from '../services/db.js';
import { enviarPendientes } from '../services/sync.js';
import { subscribe } from '../services/store.js';
import { getSession } from '../services/auth.js';
import { MSG } from '../config.js';
import { fmtDate, fmtHoraSeg, esc } from '../util.js';
import { escucharLecturas } from '../services/lecturasNube.js';
import { fuenteTexto, signosTexto, actividadTexto } from '../models/lectura.js';
import { zonaFc } from '../models/reporte.js';
import { mountReportes } from './reportes.js';

// Práctica 12: con 1 000 lecturas, dibujar la lista completa bloqueaba la pantalla. Se dibujan 100 y "Mostrar más".
export const PAGINA = 100;

const etiqueta = (m) => (m.synced ? ['ok', 'Enviada'] : m.error ? ['bad', 'Rechazada'] : ['', 'Pendiente']);

export function mount(el) {
  el.innerHTML = `
    <div class="segmentos" role="tablist">
      <button role="tab" class="on" data-v="reportes" aria-selected="true">Reportes por día</button>
      <button role="tab" data-v="lecturas" aria-selected="false">Lecturas</button>
    </div>
    <section id="v-reportes" class="stack"></section>
    <section id="v-lecturas" class="stack" hidden>
      <ul class="lecturas" id="nube"><li class="muted">Cargando…</li></ul>
      <div id="local" hidden>
        <h3 class="titulo-seccion">Pendientes en este teléfono</h3>
        <button class="btn" id="sync">Enviar pendientes</button>
        <p class="muted small" id="msg" aria-live="polite"></p>
        <ul class="list" id="ls"></ul>
        <button class="btn ghost" id="mas" type="button" hidden></button>
      </div>
    </section>`;
  const $ = (id) => el.querySelector('#' + id);

  // Pestañas
  el.querySelectorAll('.segmentos button').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('.segmentos button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', String(x === b)); });
    $('v-reportes').hidden = b.dataset.v !== 'reportes';
    $('v-lecturas').hidden = b.dataset.v !== 'lecturas';
  }));

  const offReportes = mountReportes($('v-reportes'));

  // Lecturas guardadas en la base (en vivo): las del reloj llegan cada 5 s
  const offNube = escucharLecturas({
    limite: 30,
    alCambiar: (lista) => {
      $('nube').innerHTML = lista.length ? lista.map((m) => `
        <li class="lectura z-${zonaFc(m.frecuenciaCardiaca)}">
          <span class="lec-fc"><strong>${m.frecuenciaCardiaca ?? '--'}</strong><small>bpm</small></span>
          <div><b>${fmtHoraSeg(m.fechaCaptura ?? m.fecha)}</b> <span class="fuente">${esc(fuenteTexto(m))}</span>
            <span class="muted small">${esc([signosTexto(m).replace(/^FC \d+ bpm( · )?/, ''), actividadTexto(m)].filter(Boolean).join(' · '))}</span>
            ${m.alertas?.length ? `<span class="error small">${esc(m.alertas.join(', '))}</span>` : ''}</div>
        </li>`).join('')
        : '<li class="muted">Todavía no hay lecturas guardadas.</li>';
    },
    alError: () => { $('nube').innerHTML = '<li class="error small">No se pudieron consultar las lecturas.</li>'; }
  });

  // Lecturas que esperan en este teléfono (wearable Bluetooth o simulado). Si no hay, la sección no se muestra.
  let visibles = PAGINA, todas = [];
  const item = (m) => {
    const [cls, txt] = etiqueta(m);
    const w = m.wearable;
    return `<li><div><b>${fmtDate(m.timestamp)}</b>
        <span class="muted small">${esc(w ? `FC ${w.heartRate ?? '--'} bpm` : 'Solo teléfono')}${m.activity ? ` · ${esc(m.activity)}` : ''}</span>
        ${m.error ? `<span class="error small">${esc(m.error)}</span>` : ''}</div>
        <span class="tag ${cls}">${txt}</span>
        <button class="del" data-id="${m.id}" aria-label="Eliminar lectura">×</button></li>`;
  };
  const boton = () => {
    const restantes = todas.length - Math.min(visibles, todas.length);
    $('mas').hidden = restantes <= 0;
    $('mas').textContent = `Mostrar ${Math.min(PAGINA, restantes)} más (${restantes} restantes)`;
  };
  $('mas').addEventListener('click', () => {
    $('ls').insertAdjacentHTML('beforeend', todas.slice(visibles, visibles + PAGINA).map(item).join(''));
    visibles += PAGINA;
    boton();
  });
  const load = async () => {
    todas = await measurementsDao.obtenerTodos(getSession()?.user.id);   // solo las del usuario en sesión (D-01)
    $('local').hidden = !todas.length;
    boton();
    $('ls').innerHTML = todas.slice(0, visibles).map(item).join('');
  };
  $('ls').addEventListener('click', async (e) => {
    const id = e.target.dataset?.id; if (!id) return;
    try { await measurementsDao.eliminar(id); } catch { $('msg').textContent = 'No se pudo eliminar la lectura.'; $('msg').className = 'error small'; }
    load();
  });
  $('sync').addEventListener('click', async () => {
    $('msg').textContent = MSG.loading; $('msg').className = 'muted small';
    try {
      const r = await enviarPendientes();
      $('msg').textContent = r.total ? `${r.enviadas} enviada(s), ${r.rechazadas} rechazada(s).` : 'No hay lecturas pendientes.';
    } catch { $('msg').textContent = MSG.error; $('msg').className = 'error small'; }
    load();
  });
  load();
  const off = subscribe((k) => k === 'monitor' && load());
  return () => { off(); offNube(); offReportes(); };
}
