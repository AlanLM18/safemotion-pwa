// Mi reloj (pantalla principal del paciente): su pulso en vivo desde el Google Pixel Watch, sus signos vitales,
// su actividad del día y los accesos al doctor, a su reporte y al SOS.
// La detección de caídas (reloj y teléfono) trabaja en segundo plano; el paciente no ve detalles técnicos.
// SpO₂ y temperatura son ESTIMADOS por ahora (el Pixel Watch no los entrega): se indica en cada tarjeta.
import { getState, subscribe } from '../services/store.js';
import { abrirSOS } from './sos.js';
import { enLinea, antiguedadMs, haceTexto } from '../models/lectura.js';
import { zonaFc, TEXTO_ZONA, META_PASOS } from '../models/reporte.js';
import { evaluarAlertas } from '../models/alerts.js';
import { lineaPulso, anillo, icono, ICONOS } from '../ui/graficas.js';
import { esc, fmtHora } from '../util.js';
import { pasosSos, ESTADO_SOS } from '../models/emergencia.js';

const saludo = (h = new Date().getHours()) => (h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches');
export const iniciales = (n) => String(n ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

export function mount(el, { user }) {
  const hoy = new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
  el.innerHTML = `
    <section class="saludo">
      <div><p class="muted small cap">${esc(hoy)}</p><h2>${saludo()}, ${esc(user.nombre.split(' ')[0])}</h2></div>
      <a class="avatar" href="#/cuenta" aria-label="Mi cuenta">${esc(iniciales(user.nombre))}</a>
    </section>

    <section class="pulso-card" id="pulso" aria-live="polite">
      <div class="pulso-cab">
        <span class="disp">${icono(ICONOS.reloj)} Google Pixel Watch</span>
        <span class="estado" id="estado">Conectando…</span>
      </div>
      <div class="pulso-centro">
        <span class="latido" id="latido">${icono(ICONOS.corazon)}</span>
        <div><strong id="fc">--</strong><span class="u">bpm</span></div>
        <span class="zona" id="zona"></span>
      </div>
      <div id="linea"></div>
      <div class="pulso-pie"><span id="pie">Esperando lecturas de tu reloj…</span><span class="bat" id="bat"></span></div>
    </section>

    <section class="acciones-rapidas">
      <a class="accion" href="#/doctor"><span class="burbuja azul">${icono(ICONOS.chat)}</span><span>Hablar con mi doctor</span></a>
      <a class="accion" href="#/historial"><span class="burbuja verde">${icono(ICONOS.reporte)}</span><span>Mi reporte de hoy</span></a>
      <button class="accion" id="sos" type="button"><span class="burbuja roja">${icono(ICONOS.sos)}</span><span>SOS emergencia</span></button>
    </section>

    <section class="sos-avance" id="sos-av" aria-live="polite" hidden></section>

    <button class="alerta-card" id="alerta" type="button" hidden>
      ${icono(ICONOS.sos)}<div><strong id="alerta-t"></strong><span>Toca para hablar con tu doctor ahora.</span></div>
    </button>

    <h3 class="titulo-seccion">Signos vitales</h3>
    <section class="mosaico">
      <div class="dato azul">${icono(ICONOS.gota)}<span class="k">Oxígeno (SpO₂)</span><strong><span id="v-spo2">--</span> <small>%</small></strong><small class="est" id="v-spo2-z">Estimado</small></div>
      <div class="dato naranja">${icono(ICONOS.termometro)}<span class="k">Temperatura</span><strong><span id="v-temp">--</span> <small>°C</small></strong><small class="est" id="v-temp-z">Estimada</small></div>
    </section>

    <h3 class="titulo-seccion">Tu actividad de hoy</h3>
    <section class="metricas">
      <div class="metrica" id="m-pasos"></div>
      <div class="metrica" id="m-kcal"></div>
      <div class="metrica" id="m-act"></div>
    </section>`;
  const $ = (id) => el.querySelector('#' + id);

  const paint = () => {
    const { reloj, wearable: w } = getState();
    const m = reloj.ultima;
    const vivo = !!m && enLinea(m);
    const fc = vivo ? m.frecuenciaCardiaca : (w.connected ? w.heartRate : null);
    const zona = zonaFc(fc);

    $('pulso').dataset.zona = fc != null ? zona : 'sin-dato';
    $('estado').textContent = !reloj.cargado ? 'Conectando…' : vivo ? 'En línea' : m ? `Sin señal · ${haceTexto(antiguedadMs(m))}` : 'Sin lecturas';
    $('estado').className = `estado ${vivo ? 'ok' : 'off'}`;
    $('fc').textContent = fc ?? '--';
    $('zona').textContent = fc != null ? TEXTO_ZONA[zona] : '';
    $('latido').classList.toggle('late', fc != null);
    $('latido').style.animationDuration = fc ? `${60 / fc}s` : '';
    $('linea').innerHTML = lineaPulso(reloj.lista.slice(0, 30).map((x) => x.frecuenciaCardiaca).reverse());
    $('pie').textContent = reloj.error ? 'No se pudo conectar con tu reloj. Revisa tu internet.'
      : !m ? 'Ponte el reloj y abre SafeMotion en él.'
        : vivo ? `Actualizado ${haceTexto(antiguedadMs(m))}`
          : '¿Traes puesto el reloj con la app abierta?';
    $('bat').innerHTML = m?.bateria != null ? `${icono(ICONOS.bateria)} ${m.bateria} %` : '';

    const alertas = [...new Set([...(vivo ? m.alertas ?? [] : []), ...evaluarAlertas(w.connected ? w : null).map((a) => a.tipo)])];
    $('alerta').hidden = !alertas.length;
    $('alerta-t').textContent = alertas.join(' · ');

    // SpO₂ y temperatura (estimados por ahora)
    $('v-spo2').textContent = vivo ? (m.spo2 ?? '--') : '--';
    $('v-temp').textContent = vivo ? (m.temperatura ?? '--') : '--';
    $('v-spo2-z').textContent = vivo && m.spo2 != null ? `${m.spo2 >= 95 ? 'Normal' : 'Bajo'} · estimado` : 'Estimado';
    $('v-temp-z').textContent = vivo && m.temperatura != null ? `${m.temperatura <= 37.5 ? 'Normal' : 'Elevada'} · estimada` : 'Estimada';

    const pasos = m?.pasos ?? 0;
    $('m-pasos').innerHTML = `${anillo(pasos / META_PASOS, { valor: pasos >= 10000 ? `${Math.round(pasos / 1000)}k` : pasos, clase: 'verde' })}
      <span class="k">Pasos</span><small>Meta ${META_PASOS.toLocaleString('es-MX')}</small>`;
    $('m-kcal').innerHTML = `${anillo((m?.calorias ?? 0) / 300, { valor: m?.calorias ?? 0, unidad: 'kcal', clase: 'naranja' })}
      <span class="k">Calorías</span><small>Por actividad</small>`;
    const act = vivo ? m.actividad : null;
    const nivel = { reposo: 0.2, caminando: 0.6, corriendo: 1 }[act] ?? 0;
    const corto = { reposo: 'Reposo', caminando: 'Camina', corriendo: 'Corre' }[act] ?? '--';
    $('m-act').innerHTML = `${anillo(nivel, { valor: corto, clase: 'morado texto' })}
      <span class="k">Actividad</span><small>${esc(act ?? 'Sin dato')}</small>`;
  };

  // Avance del SOS del paciente: recepción lo recibe → lo canaliza con el doctor de turno → el doctor lo atiende
  const pintarSos = () => {
    const e = getState().sos.actual, caja = $('sos-av');
    caja.hidden = !e;
    if (!e) return;
    caja.dataset.estado = e.estado;
    caja.innerHTML = `
      <div class="sos-cab">${icono(ICONOS.sos)}<div><strong>${e.estado === ESTADO_SOS.ATENDIDA ? 'Tu SOS fue atendido' : 'Tu SOS está en curso'}</strong>
        <span>Enviado a las ${fmtHora(e.fecha)}</span></div></div>
      <ol class="pasos-sos">${pasosSos(e).map((p) => `<li class="${p.hecho ? 'hecho' : ''}"><span class="punto"></span><div><b>${esc(p.titulo)}</b><small>${esc(p.detalle)}</small></div></li>`).join('')}</ol>
      <a class="btn" href="#/doctor">Ir al chat con mi doctor</a>`;
  };

  $('sos').addEventListener('click', () => abrirSOS());
  $('alerta').addEventListener('click', () => { location.hash = '/doctor?alerta=1'; });
  paint(); pintarSos();
  const timer = setInterval(paint, 5000);   // "hace X s" y en línea / sin señal
  const off = subscribe((k) => (k === 'sos' ? pintarSos() : ['reloj', 'wearable'].includes(k) && paint()));
  return () => { off(); clearInterval(timer); };
}
