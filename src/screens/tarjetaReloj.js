// Tarjeta en vivo con lo que manda el reloj Google Pixel Watch del paciente (pulso, pasos, calorías, batería y
// actividad). La usan Inicio (el propio paciente) y Consultas (el doctor viendo a un paciente).
import { escucharLecturas } from '../services/lecturasNube.js';
import { ultimaDelReloj, enLinea, antiguedadMs, haceTexto, signosTexto } from '../models/lectura.js';
import { esc, fmtHoraSeg } from '../util.js';

export function mountTarjetaReloj(box, { pacienteId = null, alCambiar = () => {} } = {}) {
  box.classList.add('card', 'reloj');
  box.innerHTML = `
    <div class="reloj-cab"><span class="k">Reloj Google Pixel Watch</span><span class="tag" id="r-estado">Buscando…</span></div>
    <div class="reloj-fc"><span aria-hidden="true">❤</span><strong id="r-fc">--</strong><small>bpm</small></div>
    <p class="banner" id="r-alerta" hidden></p>
    <section class="grid">
      <div class="tile"><span class="k">Pasos</span><strong id="r-pasos">--</strong></div>
      <div class="tile"><span class="k">Calorías</span><strong id="r-kcal">--</strong></div>
      <div class="tile"><span class="k">Actividad</span><strong id="r-act">--</strong></div>
      <div class="tile"><span class="k">Batería del reloj</span><strong id="r-bat">--</strong></div>
    </section>
    <p class="muted small" id="r-info" aria-live="polite">Esperando lecturas del reloj…</p>`;
  const $ = (id) => box.querySelector('#' + id);
  let ultima = null;

  const pintarEstado = () => {
    const tag = $('r-estado');
    if (!ultima) { tag.textContent = 'Sin lecturas'; tag.className = 'tag'; return; }
    const vivo = enLinea(ultima);
    tag.textContent = vivo ? 'En línea' : `Sin señal · ${haceTexto(antiguedadMs(ultima))}`;
    tag.className = `tag ${vivo ? 'ok' : 'bad'}`;
    $('r-info').textContent = `Última lectura ${haceTexto(antiguedadMs(ultima))} (${fmtHoraSeg(ultima.fechaCaptura ?? ultima.fecha)}) · ${esc(signosTexto(ultima))}`;
  };

  const pintar = (lista) => {
    ultima = ultimaDelReloj(lista);
    alCambiar(ultima);
    if (!ultima) {
      $('r-info').textContent = 'Aún no hay lecturas del reloj. Inicia sesión en el reloj con el PIN del paciente y póntelo.';
      pintarEstado();
      return;
    }
    const alertas = ultima.alertas ?? [];
    $('r-fc').textContent = ultima.frecuenciaCardiaca ?? '--';
    $('r-fc').classList.toggle('alerta', alertas.length > 0);
    $('r-pasos').textContent = ultima.pasos ?? '--';
    $('r-kcal').textContent = ultima.calorias ?? '--';
    $('r-act').textContent = ultima.actividad ?? '--';
    $('r-bat').textContent = ultima.bateria != null ? `${ultima.bateria} %` : '--';
    $('r-alerta').hidden = !alertas.length || !enLinea(ultima);
    $('r-alerta').textContent = alertas.join(' · ');
    pintarEstado();
  };

  const off = escucharLecturas({
    pacienteId, limite: 10, alCambiar: pintar,
    alError: () => { $('r-info').textContent = 'No se pudieron leer los datos del reloj. Revisa la conexión.'; }
  });
  const reloj = setInterval(pintarEstado, 1000);   // "hace X s" y en línea / sin señal
  return () => { off(); clearInterval(reloj); };
}
