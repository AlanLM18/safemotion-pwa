// Inicio del paciente: su pulso en vivo desde el reloj Google Pixel Watch, acciones rápidas (doctor, reporte, SOS),
// su actividad del día y el estado de la protección contra caídas. Sin datos técnicos.
import { getState, subscribe } from '../services/store.js';
import { abrirSOS } from './sos.js';
import { enLinea, antiguedadMs, haceTexto } from '../models/lectura.js';
import { zonaFc, TEXTO_ZONA, META_PASOS } from '../models/reporte.js';
import { evaluarAlertas } from '../models/alerts.js';
import { lineaPulso, anillo, icono, ICONOS } from '../ui/graficas.js';
import { esc } from '../util.js';

const saludo = (h = new Date().getHours()) => (h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches');
const iniciales = (n) => String(n ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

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
      <p class="pulso-pie" id="pie">Esperando lecturas de tu reloj…</p>
    </section>

    <button class="alerta-card" id="alerta" type="button" hidden>
      ${icono(ICONOS.sos)}<div><strong id="alerta-t"></strong><span>Toca para hablar con tu doctor ahora.</span></div>
    </button>

    <section class="acciones-rapidas">
      <a class="accion" href="#/doctor"><span class="burbuja azul">${icono(ICONOS.chat)}</span><span>Hablar con mi doctor</span></a>
      <a class="accion" href="#/historial"><span class="burbuja verde">${icono(ICONOS.reporte)}</span><span>Mi reporte de hoy</span></a>
      <button class="accion" id="sos" type="button"><span class="burbuja roja">${icono(ICONOS.sos)}</span><span>SOS emergencia</span></button>
    </section>

    <h3 class="titulo-seccion">Tu actividad de hoy</h3>
    <section class="metricas">
      <div class="metrica" id="m-pasos"></div>
      <div class="metrica" id="m-kcal"></div>
      <div class="metrica" id="m-bat"></div>
    </section>

    <section class="card proteccion" id="prot"></section>`;
  const $ = (id) => el.querySelector('#' + id);

  const paint = () => {
    const { reloj, caidas, wearable: w } = getState();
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
    const serie = reloj.lista.slice(0, 30).map((x) => x.frecuenciaCardiaca).reverse();
    $('linea').innerHTML = lineaPulso(serie);
    $('pie').textContent = reloj.error ? 'No se pudo conectar con tu reloj. Revisa tu internet.'
      : !m ? 'Ponte el reloj y abre SafeMotion en él para ver tu pulso aquí.'
        : vivo ? `Actualizado ${haceTexto(antiguedadMs(m))}${m.actividad ? ` · ${m.actividad}` : ''}`
          : 'Tu reloj no ha enviado lecturas en el último minuto. ¿Lo traes puesto y con la app abierta?';

    // Alertas del reloj (si está en línea) y de un wearable Bluetooth, si se conectó uno
    const alertas = [...new Set([...(vivo ? m.alertas ?? [] : []), ...evaluarAlertas(w.connected ? w : null).map((a) => a.tipo)])];
    $('alerta').hidden = !alertas.length;
    $('alerta-t').textContent = alertas.join(' · ');

    const pasos = m?.pasos ?? 0;
    $('m-pasos').innerHTML = `${anillo(pasos / META_PASOS, { valor: pasos >= 10000 ? `${Math.round(pasos / 1000)}k` : pasos, clase: 'verde' })}
      <span class="k">Pasos</span><small>Meta ${META_PASOS.toLocaleString('es-MX')}</small>`;
    $('m-kcal').innerHTML = `${anillo((m?.calorias ?? 0) / 300, { valor: m?.calorias ?? 0, unidad: 'kcal', clase: 'naranja' })}
      <span class="k">Calorías</span><small>Por actividad</small>`;
    const bat = m?.bateria;
    $('m-bat').innerHTML = `${anillo((bat ?? 0) / 100, { valor: bat != null ? `${bat}%` : '--', clase: bat != null && bat <= 15 ? 'roja' : 'azul' })}
      <span class="k">Batería</span><small>De tu reloj</small>`;

    const relojOk = vivo, telOk = caidas.activa;
    $('prot').innerHTML = `
      <div class="prot-cab">${icono(ICONOS.escudo, relojOk || telOk ? 'ok' : 'off')}
        <div><strong>${relojOk || telOk ? 'Protección contra caídas activa' : 'Protección contra caídas en pausa'}</strong>
        <span class="muted small">Si detectamos una caída tendrás 1 minuto para responder; si no, avisamos a recepción.</span></div></div>
      <ul class="checks">
        <li class="${relojOk ? 'si' : 'no'}">${icono(relojOk ? ICONOS.check : ICONOS.x)} Reloj: acelerómetro y giroscopio</li>
        <li class="${telOk ? 'si' : 'no'}">${icono(telOk ? ICONOS.check : ICONOS.x)} Teléfono: acelerómetro y giroscopio${!telOk ? ' · <a href="#/dispositivo">ver</a>' : ''}</li>
      </ul>`;
  };

  $('sos').addEventListener('click', () => abrirSOS());
  $('alerta').addEventListener('click', () => { location.hash = '/doctor?alerta=1'; });
  paint();
  const timer = setInterval(paint, 5000);   // "hace X s" y en línea / sin señal
  const off = subscribe((k) => ['reloj', 'caidas', 'wearable'].includes(k) && paint());
  return () => { off(); clearInterval(timer); };
}
