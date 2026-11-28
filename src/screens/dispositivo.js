// Mi reloj: el Google Pixel Watch del paciente (estado, lecturas en vivo y sensores), los sensores del teléfono que
// vigilan caídas (siempre activos) y, como opción avanzada, la conexión con otro wearable por Bluetooth (perfil
// estándar Heart Rate 0x180D) o el wearable simulado para pruebas.
import { connect, disconnect, isSupported } from '../services/ble.js';
import * as sim from '../services/wearableSim.js';
import * as caidas from '../services/caidas.js';
import { getState, subscribe } from '../services/store.js';
import { enLinea, antiguedadMs, haceTexto } from '../models/lectura.js';
import { zonaFc, TEXTO_ZONA } from '../models/reporte.js';
import { icono, ICONOS } from '../ui/graficas.js';
import { esc, fmt, fmtHoraSeg } from '../util.js';
import { abrirCaida } from './caida.js';

const BLE = { idle: 'Sin conectar', connecting: 'Conectando…', connected: 'Conectado', disconnected: 'Se perdió la conexión', error: 'No se pudo conectar' };

export function mount(el) {
  el.innerHTML = `
    <section class="reloj-hero" id="hero">
      <div class="reloj-dibujo" aria-hidden="true">
        <div class="correa arriba"></div>
        <div class="caratula"><span id="d-fc">--</span><small>bpm</small></div>
        <div class="correa abajo"></div>
      </div>
      <div class="reloj-info">
        <span class="k">Mi reloj</span>
        <strong>Google Pixel Watch</strong>
        <span class="estado" id="d-estado">Conectando…</span>
        <span class="muted small" id="d-sync"></span>
        <div class="bateria"><div class="barra"><span id="d-bat-barra"></span></div><span id="d-bat">--</span></div>
      </div>
    </section>

    <h3 class="titulo-seccion">Lecturas en vivo</h3>
    <section class="mosaico">
      <div class="dato rojo">${icono(ICONOS.corazon)}<span class="k">Frecuencia cardiaca</span><strong><span id="v-fc">--</span> <small>bpm</small></strong><small id="v-zona"></small></div>
      <div class="dato verde">${icono(ICONOS.pasos)}<span class="k">Pasos de hoy</span><strong id="v-pasos">--</strong></div>
      <div class="dato naranja">${icono(ICONOS.fuego)}<span class="k">Calorías</span><strong><span id="v-kcal">--</span> <small>kcal</small></strong></div>
      <div class="dato azul">${icono(ICONOS.actividad)}<span class="k">Actividad</span><strong id="v-act">--</strong></div>
    </section>
    <p class="muted small nota">SpO₂ y temperatura: el Pixel Watch no los comparte con otras apps, por eso no aparecen.</p>

    <h3 class="titulo-seccion">Sensores</h3>
    <section class="card sensores">
      <ul class="checks" id="s-reloj"></ul>
    </section>

    <section class="card telefono" id="tel">
      <div class="prot-cab">${icono(ICONOS.telefono)}
        <div><strong>Sensores de este teléfono</strong>
        <span class="muted small">Acelerómetro y giroscopio vigilan caídas mientras la app está abierta (los pasos los cuenta tu reloj).</span></div></div>
      <div class="tel-estado" id="t-estado"></div>
      <div class="xyz"><span>Giro X <b id="x">--</b></span><span>Y <b id="y">--</b></span><span>Z <b id="z">--</b></span></div>
      <button class="btn" id="t-activar" hidden>Activar sensores del teléfono</button>
      <button class="btn-link" id="t-probar" type="button">Probar el aviso de caída</button>
    </section>

    <details class="avanzado">
      <summary>Otro wearable Bluetooth (opcional)</summary>
      <p class="muted small">Funciona con cualquier wearable que use el perfil estándar de frecuencia cardiaca (0x180D), como una banda de pecho. Necesita Chrome en Android.</p>
      <div class="fila-ble"><span>Estado: <b id="b-st">--</b></span><span class="muted small" id="b-dn"></span></div>
      <button class="btn ghost" id="b-bt"></button>
      ${isSupported() ? '' : '<p class="error small">Este navegador no tiene Web Bluetooth.</p>'}
      <label class="row">Wearable simulado (pruebas)
        <select id="b-esc">${Object.keys(sim.ESCENARIOS).map((e) => `<option value="${e}">${e}</option>`).join('')}</select></label>
      <button class="btn ghost" id="b-sim"></button>
    </details>`;
  const $ = (id) => el.querySelector('#' + id);
  $('b-esc').value = sim.getEscenario();

  const paint = () => {
    const { reloj, caidas: c, gyro: g, ble, wearable: w } = getState();
    const m = reloj.ultima, vivo = !!m && enLinea(m);
    const fc = vivo ? m.frecuenciaCardiaca : null;
    $('hero').dataset.vivo = vivo ? 'si' : 'no';
    $('d-fc').textContent = fc ?? '--';
    $('d-estado').textContent = !reloj.cargado ? 'Conectando…' : vivo ? 'En línea · enviando cada 5 s' : m ? 'Sin señal' : 'Sin lecturas todavía';
    $('d-estado').className = `estado ${vivo ? 'ok' : 'off'}`;
    $('d-sync').textContent = m ? `Última lectura ${haceTexto(antiguedadMs(m))} (${fmtHoraSeg(m.fechaCaptura ?? m.fecha)})` : 'Inicia sesión en el reloj con tu PIN.';
    const bat = m?.bateria;
    $('d-bat').textContent = bat != null ? `${bat} %` : '--';
    $('d-bat-barra').style.width = `${bat ?? 0}%`;
    $('d-bat-barra').className = bat != null && bat <= 15 ? 'baja' : '';

    $('v-fc').textContent = fc ?? '--';
    $('v-zona').textContent = fc != null ? TEXTO_ZONA[zonaFc(fc)] : '';
    $('v-pasos').textContent = m?.pasos?.toLocaleString('es-MX') ?? '--';
    $('v-kcal').textContent = m?.calorias ?? '--';
    $('v-act').textContent = vivo ? (m.actividad ?? '--') : '--';

    const item = (ok, texto, detalle) => `<li class="${ok ? 'si' : 'no'}">${icono(ok ? ICONOS.check : ICONOS.x)}<span>${texto}<small>${detalle}</small></span></li>`;
    $('s-reloj').innerHTML = [
      item(vivo, 'Pulso óptico (PPG)', vivo ? `${fc} bpm` : 'sin lecturas recientes'),
      item(vivo, 'Contador de pasos', m ? `${m.pasos ?? 0} pasos hoy` : '—'),
      item(vivo, 'Reloj puesto', vivo ? 'detectado en la muñeca' : 'sin contacto o sin la app abierta'),
      item(vivo, 'Detección de caídas', 'acelerómetro + giroscopio · 1 min para responder')
    ].join('');

    $('t-estado').innerHTML = c.activa
      ? `<span class="estado ok">Activos · detección de caídas encendida</span>`
      : `<span class="estado off">${esc(c.error ?? 'Apagados')}</span>`;
    $('t-activar').hidden = c.activa;
    $('x').textContent = g.running ? fmt(g.x) : '--'; $('y').textContent = g.running ? fmt(g.y) : '--'; $('z').textContent = g.running ? fmt(g.z) : '--';

    const simOn = sim.isRunning();
    $('b-st').textContent = simOn ? 'Wearable simulado' : BLE[ble.status];
    $('b-dn').textContent = ble.error || ble.deviceName || (w.connected && w.heartRate ? `${w.heartRate} bpm` : '');
    $('b-bt').textContent = ble.status === 'connected' ? 'Desconectar' : 'Buscar wearable Bluetooth';
    $('b-bt').disabled = ble.status === 'connecting' || simOn;
    $('b-sim').textContent = simOn ? 'Detener simulación' : 'Usar wearable simulado';
    $('b-sim').disabled = ble.status === 'connected';
  };

  $('t-activar').addEventListener('click', () => caidas.start(abrirCaida));   // el toque da el permiso que piden algunos teléfonos
  $('t-probar').addEventListener('click', () => abrirCaida({ impactoG: 3.0 }));
  $('b-bt').addEventListener('click', () => (getState().ble.status === 'connected' ? disconnect() : connect()));
  $('b-sim').addEventListener('click', () => { if (sim.isRunning()) sim.stop(); else sim.start(); paint(); });
  $('b-esc').addEventListener('change', (e) => sim.setEscenario(e.target.value));
  paint();
  const timer = setInterval(paint, 5000);
  // El giroscopio llega ~20 veces por segundo: solo se actualizan sus tres valores, no toda la pantalla
  const giro = () => { const g = getState().gyro; ['x', 'y', 'z'].forEach((k) => { $(k).textContent = g.running ? fmt(g[k]) : '--'; }); };
  const off = subscribe((k) => (k === 'gyro' ? giro() : ['reloj', 'caidas', 'ble', 'wearable'].includes(k) && paint()));
  return () => { off(); clearInterval(timer); };
}
