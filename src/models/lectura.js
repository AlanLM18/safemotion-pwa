// Lecturas guardadas en la base (usuarios/{uid}/mediciones): las del reloj Google Pixel Watch (fuente "reloj") y las
// que envía esta app desde el teléfono (wearable BLE o simulado + giroscopio). Funciones puras para mostrarlas igual
// en Inicio, Historial y Consultas del doctor.

export const EN_LINEA_MS = 60_000;   // el reloj manda una lectura cada 5 s; sin lecturas en 1 min se considera fuera de línea

const FUENTES = { reloj: 'Reloj Pixel Watch', merged: 'Teléfono + wearable', wearable: 'Wearable', phone: 'Teléfono' };
export const fuenteTexto = (m) => FUENTES[m?.fuente] ?? 'Teléfono';
export const esDelReloj = (m) => m?.fuente === 'reloj';

/** Milisegundos desde que se tomó la lectura (usa la fecha de captura del dispositivo si existe). */
export function antiguedadMs(m, ahora = Date.now()) {
  const t = Date.parse(m?.fechaCaptura ?? m?.fecha);
  return Number.isNaN(t) ? Infinity : Math.max(0, ahora - t);
}

export function haceTexto(ms) {
  if (!Number.isFinite(ms)) return 'sin fecha';
  const s = Math.round(ms / 1000);
  if (s < 60) return `hace ${s} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `hace ${h} h` : `hace ${Math.round(h / 24)} d`;
}

export const enLinea = (m, ahora = Date.now()) => antiguedadMs(m, ahora) <= EN_LINEA_MS;

/** Signos de una lectura: lo que el dispositivo no mide se omite en vez de mostrar 0 o "null". */
export function signosTexto(m) {
  return [
    m.frecuenciaCardiaca != null && `FC ${m.frecuenciaCardiaca} bpm`,
    m.spo2 != null && `SpO₂ ${m.spo2} %`,
    m.temperatura != null && `${m.temperatura} °C`
  ].filter(Boolean).join(' · ') || 'Sin signos vitales';
}

export function actividadTexto(m) {
  return [
    m.pasos != null && `${m.pasos} pasos`,
    m.calorias != null && m.calorias > 0 && `${m.calorias} kcal`,
    m.actividad,
    m.bateria != null && `batería ${m.bateria} %`
  ].filter(Boolean).join(' · ');
}

/** La lectura más reciente del reloj dentro de una lista ordenada de más nueva a más vieja. */
export const ultimaDelReloj = (lista) => (lista ?? []).find(esDelReloj) ?? null;
