// Lecturas del reloj Google Pixel Watch en la app: formato, en línea / sin señal y validación sin temperatura.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fuenteTexto, esDelReloj, antiguedadMs, haceTexto, enLinea, signosTexto, actividadTexto, ultimaDelReloj, EN_LINEA_MS } from '../src/models/lectura.js';
import { validateMedicionRequest } from '../src/models/measurement.js';
import { evaluarAlertas } from '../src/models/alerts.js';

const ahora = Date.parse('2026-11-28T18:00:00Z');
const delReloj = (extra = {}) => ({ fuente: 'reloj', frecuenciaCardiaca: 74, temperatura: null, spo2: null, pasos: 320, calorias: 13, actividad: 'caminando', bateria: 81, fechaCaptura: '2026-11-28T17:59:55Z', fecha: '2026-11-28T17:59:56Z', alertas: [], ...extra });

test('R1 una lectura del reloj se identifica y se nombra como "Reloj Pixel Watch"', () => {
  assert.equal(esDelReloj(delReloj()), true);
  assert.equal(fuenteTexto(delReloj()), 'Reloj Pixel Watch');
  assert.equal(fuenteTexto({ fuente: 'merged' }), 'Teléfono + wearable');
});

test('R2 lo que el reloj no mide (temperatura, SpO2) no se muestra como 0 ni como "null"', () => {
  assert.equal(signosTexto(delReloj()), 'FC 74 bpm');
  assert.equal(actividadTexto(delReloj()), '320 pasos · 13 kcal · caminando · batería 81 %');
  assert.equal(signosTexto({ frecuenciaCardiaca: 80, spo2: 97, temperatura: 36.6 }), 'FC 80 bpm · SpO₂ 97 % · 36.6 °C');
});

test('R3 en línea si la última lectura tiene menos de 1 min; la antigüedad usa la fecha de captura del reloj', () => {
  assert.equal(antiguedadMs(delReloj(), ahora), 5000);
  assert.equal(enLinea(delReloj(), ahora), true);
  assert.equal(enLinea(delReloj({ fechaCaptura: new Date(ahora - EN_LINEA_MS - 1).toISOString() }), ahora), false);
  assert.equal(haceTexto(5000), 'hace 5 s');
  assert.equal(haceTexto(3 * 60_000), 'hace 3 min');
  assert.equal(haceTexto(Infinity), 'sin fecha');
});

test('R4 ultimaDelReloj toma la más reciente del reloj aunque haya lecturas del teléfono más nuevas', () => {
  const lista = [{ fuente: 'merged', frecuenciaCardiaca: 90 }, delReloj({ frecuenciaCardiaca: 70 }), delReloj({ frecuenciaCardiaca: 65 })];
  assert.equal(ultimaDelReloj(lista).frecuenciaCardiaca, 70);
  assert.equal(ultimaDelReloj([{ fuente: 'merged' }]), null);
  assert.equal(ultimaDelReloj(undefined), null);
});

test('R5 una medición sin temperatura (Pixel Watch) es válida y no genera alerta de fiebre', () => {
  const req = { frecuenciaCardiaca: 118, temperatura: null, spo2: null, pasos: 10, calorias: 0, actividad: 'reposo', bateria: 50 };
  assert.deepEqual(validateMedicionRequest(req), []);
  assert.deepEqual(evaluarAlertas({ heartRate: 118, temperature: null, spo2: null }).map((a) => a.tipo), ['Frecuencia cardiaca alta']);
  assert.deepEqual(validateMedicionRequest({ ...req, temperatura: 44 }), ['temperatura fuera de rango (30-43)']);
});

// ---------- Detección de caídas con los sensores del teléfono ----------
import { crearDetectorCaidas, G } from '../src/models/detectorCaidas.js';
import { analizarReporte, zonaFc, fechaDelReporte, horaPico, duracionTexto } from '../src/models/reporte.js';

// Simula muestras a 50 Hz: [ms, g, giro rad/s]
function simular(tramos) {
  const caidas = [];
  const d = crearDetectorCaidas((c) => caidas.push(c));
  let t = 0;
  for (const [duracion, g, giro] of tramos) {
    for (let i = 0; i < duracion; i += 20, t += 20) { d.giro(giro, 0, 0, t); d.acel(0, 0, g * G, t); }
  }
  return caidas;
}

test('R6 caída real: caída libre + golpe fuerte + giro brusco + quieto en el suelo → se detecta', () => {
  const c = simular([[1000, 1, 0], [300, 0.2, 4], [60, 3.2, 5], [3000, 1, 0]]);
  assert.equal(c.length, 1);
  assert.ok(c[0].impactoG >= 3 && c[0].giro >= 3);
});
test('R7 golpe sin giro (teléfono que cae plano sobre la mesa) → NO es caída', () => {
  assert.equal(simular([[1000, 1, 0], [300, 0.2, 0.5], [60, 3.2, 0.5], [3000, 1, 0]]).length, 0);
});
test('R8 golpe con giro pero la persona sigue moviéndose (se levantó) → NO es caída', () => {
  const mov = Array.from({ length: 30 }, (_, i) => [100, i % 2 ? 1.6 : 0.5, 1]);
  assert.equal(simular([[1000, 1, 0], [300, 0.2, 4], [60, 3.2, 5], ...mov]).length, 0);
});
test('R9 dos caídas seguidas en menos de 30 s solo avisan una vez', () => {
  const una = [[300, 0.2, 4], [60, 3.2, 5], [3000, 1, 0]];
  assert.equal(simular([[1000, 1, 0], ...una, [2000, 1, 0], ...una]).length, 1);
});

// ---------- Reporte diario ----------
const reporte = (extra = {}) => ({ fecha: '2026-11-28', lecturas: 720, fcPromedio: 78, fcMin: 61, fcMax: 118, fcReposo: 72, pasos: 3200, calorias: 128,
  alertasAlta: 0, alertasBaja: 0, fcPorHora: Array.from({ length: 24 }, (_, h) => (h >= 8 && h <= 20 ? 70 + h : null)), final: false, ...extra });

test('R10 zonas de frecuencia con los mismos límites de las alertas', () => {
  assert.equal(zonaFc(44), 'baja'); assert.equal(zonaFc(72), 'normal'); assert.equal(zonaFc(105), 'elevada'); assert.equal(zonaFc(111), 'alta'); assert.equal(zonaFc(null), 'sin-dato');
});
test('R11 análisis de un día normal: reposo dentro de lo normal, rango, hora pico y avance de pasos', () => {
  const a = analizarReporte(reporte());
  assert.equal(a.estado, 'bien');
  assert.equal(a.titulo, 'Día sin alertas');
  assert.match(a.puntos[0], /72 bpm, dentro de lo normal/);
  assert.ok(a.puntos.some((p) => /entre 61 y 118 bpm/.test(p)));
  assert.ok(a.puntos.some((p) => /20:00 \(90 bpm/.test(p)));
  assert.ok(a.puntos.some((p) => /53 % de la meta/.test(p)));
});
test('R12 un día con pulso alto queda marcado para atención', () => {
  const a = analizarReporte(reporte({ alertasAlta: 3 }));
  assert.equal(a.estado, 'atencion');
  assert.equal(a.titulo, '3 alertas');
  assert.ok(a.puntos.some((p) => /3 lectura\(s\) con el pulso por arriba de 110/.test(p)));
  assert.equal(analizarReporte({ lecturas: 0 }).estado, 'sin-datos');
});
test('R13 fechas y duraciones legibles', () => {
  const hoy = new Date(2026, 10, 28, 15);
  assert.equal(fechaDelReporte('2026-11-28', hoy), 'Hoy');
  assert.equal(fechaDelReporte('2026-11-27', hoy), 'Ayer');
  assert.match(fechaDelReporte('2026-11-20', hoy), /20 de noviembre/);
  assert.equal(duracionTexto(45), '45 min');
  assert.equal(duracionTexto(135), '2 h 15 min');
  assert.equal(horaPico([null, 80, 95, 60]), 2);
});

// ---------- SOS: vigencia de 6 h y avisos al paciente ----------
import { sosVigente, pasosSos, VIGENCIA_SOS_MS } from '../src/models/emergencia.js';
import { sosDelPaciente, avisoDeCambio } from '../src/services/sosPaciente.js';

test('R14 un SOS activo de hace más de 6 h ya no bloquea uno nuevo (el del 05/11 que nadie cerró)', () => {
  const ahora = Date.parse('2026-11-30T12:00:00Z');
  assert.equal(sosVigente({ estado: 'CANALIZADA', fecha: '2026-11-05T23:26:42Z' }, ahora), false);
  assert.equal(sosVigente({ estado: 'ABIERTA', fecha: new Date(ahora - 60_000).toISOString() }, ahora), true);
  assert.equal(sosVigente({ estado: 'ABIERTA', fecha: new Date(ahora - VIGENCIA_SOS_MS - 1).toISOString() }, ahora), false);
  assert.equal(sosVigente({ estado: 'ATENDIDA', fecha: new Date(ahora).toISOString() }, ahora), false);
});
test('R15 el paciente ve los pasos y recibe un aviso en cada cambio: recepción → doctor de turno → atendido', () => {
  const abierta = { id: 's1', estado: 'ABIERTA', fecha: '2026-11-30T11:59:00Z' };
  const canalizada = { ...abierta, estado: 'CANALIZADA', canalizadaANombre: 'Dra. Ana Torres' };
  const atendida = { ...canalizada, estado: 'ATENDIDA', atendidaPor: 'Dra. Ana Torres', fechaAtencion: '2026-11-30T12:05:00Z' };
  assert.equal(avisoDeCambio(null, abierta), null);   // al enviarlo ya vio "recepción ya la recibió"
  assert.equal(avisoDeCambio(abierta, canalizada).texto, 'Recepción te canalizó con Dra. Ana Torres');
  assert.equal(avisoDeCambio(canalizada, atendida).texto, 'Dra. Ana Torres atendió tu SOS');
  assert.equal(avisoDeCambio(canalizada, canalizada), null);
  assert.deepEqual(pasosSos(canalizada).map((p) => p.hecho), [true, true, false]);
  assert.equal(pasosSos(atendida)[2].titulo, 'Atendido por Dra. Ana Torres');
  const ahora = Date.parse('2026-11-30T12:10:00Z');
  assert.equal(sosDelPaciente([atendida, { id: 'viejo', estado: 'CANALIZADA', fecha: '2026-11-05T23:26:42Z' }], ahora).id, 's1');
});
