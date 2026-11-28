// Reporte diario del reloj (usuarios/{uid}/reportesDiarios/{AAAA-MM-DD}): análisis para el paciente y el doctor.
// Funciones puras: interpretan los números del día con los mismos umbrales de alertas de la app.
import { UMBRALES } from './alerts.js';

export const META_PASOS = 6000;

/** Zona de una frecuencia cardiaca: baja, normal, elevada o alta (los mismos límites de las alertas). */
export function zonaFc(fc) {
  if (fc == null) return 'sin-dato';
  if (fc < UMBRALES.fcMin) return 'baja';
  if (fc > UMBRALES.fcMax) return 'alta';
  if (fc > 100) return 'elevada';
  return 'normal';
}

export const TEXTO_ZONA = { baja: 'Baja', normal: 'Normal', elevada: 'Elevada', alta: 'Alta', 'sin-dato': 'Sin dato' };

/** "sábado 28 de noviembre" (o "Hoy" / "Ayer"). fecha = 'AAAA-MM-DD' en hora local. */
export function fechaDelReporte(fecha, hoy = new Date()) {
  const [a, m, d] = fecha.split('-').map(Number);
  const dia = new Date(a, m - 1, d);
  const base = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const dif = Math.round((base - dia) / 86_400_000);
  if (dif === 0) return 'Hoy';
  if (dif === 1) return 'Ayer';
  return dia.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
}

export const duracionTexto = (min) => (min == null ? '--' : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`);

/** Hora del día con la frecuencia promedio más alta (para el análisis). */
export function horaPico(fcPorHora = []) {
  let mejor = null;
  fcPorHora.forEach((v, h) => { if (v != null && (mejor == null || v > fcPorHora[mejor])) mejor = h; });
  return mejor;
}

/** Análisis en lenguaje sencillo: estado general y puntos a destacar del día. */
export function analizarReporte(r) {
  const puntos = [];
  if (!r || !r.lecturas) return { estado: 'sin-datos', titulo: 'Sin lecturas', puntos: ['El reloj no registró lecturas este día.'] };
  const alertas = (r.alertasAlta ?? 0) + (r.alertasBaja ?? 0);
  const reposo = zonaFc(r.fcReposo);
  if (r.fcReposo != null) {
    puntos.push(reposo === 'normal'
      ? `Tu frecuencia en reposo fue de ${r.fcReposo} bpm, dentro de lo normal (60 a 100 bpm).`
      : `Tu frecuencia en reposo fue de ${r.fcReposo} bpm (${TEXTO_ZONA[reposo].toLowerCase()}). Coméntalo con tu doctor.`);
  }
  if (r.fcMin != null && r.fcMax != null) puntos.push(`Estuvo entre ${r.fcMin} y ${r.fcMax} bpm durante el día.`);
  const pico = horaPico(r.fcPorHora);
  if (pico != null) puntos.push(`El ritmo más alto fue alrededor de las ${String(pico).padStart(2, '0')}:00 (${r.fcPorHora[pico]} bpm en promedio).`);
  if (r.alertasAlta) puntos.push(`${r.alertasAlta} lectura(s) con el pulso por arriba de ${UMBRALES.fcMax} bpm.`);
  if (r.alertasBaja) puntos.push(`${r.alertasBaja} lectura(s) con el pulso por debajo de ${UMBRALES.fcMin} bpm.`);
  if (r.pasos != null) {
    const pct = Math.round((r.pasos / META_PASOS) * 100);
    puntos.push(pct >= 100 ? `Cumpliste tu meta: ${r.pasos.toLocaleString('es-MX')} pasos.` : `${r.pasos.toLocaleString('es-MX')} pasos (${pct} % de la meta de ${META_PASOS.toLocaleString('es-MX')}).`);
  }
  const estado = alertas > 0 || (reposo !== 'normal' && reposo !== 'sin-dato') ? 'atencion' : 'bien';
  return { estado, titulo: estado === 'bien' ? 'Día sin alertas' : `${alertas || 'Revisar'} ${alertas === 1 ? 'alerta' : alertas ? 'alertas' : ''}`.trim(), puntos };
}
