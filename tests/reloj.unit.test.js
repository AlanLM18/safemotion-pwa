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
