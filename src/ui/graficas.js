// Gráficas ligeras en SVG (sin librerías): línea del pulso, barras por hora y anillos de progreso.
// Devuelven texto SVG para insertar con innerHTML; los colores salen de las variables CSS del tema.
import { zonaFc } from '../models/reporte.js';

/** Línea del pulso de las últimas lecturas (de la más vieja a la más nueva), con área sombreada. */
export function lineaPulso(valores, { ancho = 300, alto = 64 } = {}) {
  const v = valores.filter((x) => x != null);
  if (v.length < 2) return `<svg class="g-linea" viewBox="0 0 ${ancho} ${alto}" aria-hidden="true"></svg>`;
  const min = Math.min(...v) - 4, max = Math.max(...v) + 4;
  const x = (i) => (i / (v.length - 1)) * ancho;
  const y = (f) => alto - ((f - min) / (max - min)) * (alto - 6) - 3;
  const puntos = v.map((f, i) => `${x(i).toFixed(1)},${y(f).toFixed(1)}`).join(' ');
  return `<svg class="g-linea" viewBox="0 0 ${ancho} ${alto}" preserveAspectRatio="none" role="img" aria-label="Pulso de las últimas lecturas: de ${Math.min(...v)} a ${Math.max(...v)} bpm">
    <polygon class="area" points="0,${alto} ${puntos} ${ancho},${alto}"/>
    <polyline class="trazo" points="${puntos}"/>
    <circle class="punto" cx="${x(v.length - 1)}" cy="${y(v.at(-1))}" r="3.5"/>
  </svg>`;
}

/** Barras de la frecuencia promedio por hora (24 valores; null = sin lecturas), coloreadas por zona. */
export function barrasPorHora(fcPorHora = [], { alto = 120 } = {}) {
  const v = Array.from({ length: 24 }, (_, h) => fcPorHora[h] ?? null);
  const max = Math.max(120, ...v.filter((x) => x != null));
  const ancho = 24 * 12;
  const barras = v.map((f, h) => {
    if (f == null) return `<rect class="vacia" x="${h * 12 + 2}" y="${alto - 22}" width="8" height="2" rx="1"/>`;
    const a = Math.max(4, ((f - 30) / (max - 30)) * (alto - 28));
    return `<rect class="z-${zonaFc(f)}" x="${h * 12 + 2}" y="${alto - 20 - a}" width="8" height="${a}" rx="3"><title>${String(h).padStart(2, '0')}:00 · ${f} bpm</title></rect>`;
  }).join('');
  const etiquetas = [0, 6, 12, 18, 23].map((h) => `<text x="${h * 12 + 6}" y="${alto - 4}" text-anchor="middle">${String(h).padStart(2, '0')}</text>`).join('');
  return `<svg class="g-barras" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Frecuencia cardiaca promedio por hora">${barras}${etiquetas}</svg>`;
}

/** Anillo de progreso (0 a 1) con un valor al centro. */
export function anillo(fraccion, { valor = '', unidad = '', clase = '' } = {}) {
  const r = 26, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, fraccion || 0));
  return `<svg class="g-anillo ${clase}" viewBox="0 0 64 64" aria-hidden="true">
    <circle class="fondo" cx="32" cy="32" r="${r}"/>
    <circle class="avance" cx="32" cy="32" r="${r}" stroke-dasharray="${(f * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 32 32)"/>
    <text x="32" y="${unidad ? 33 : 37}" text-anchor="middle" class="valor">${valor}</text>
    ${unidad ? `<text x="32" y="45" text-anchor="middle" class="unidad">${unidad}</text>` : ''}
  </svg>`;
}

/** Ícono SVG de trazo (24×24) a partir de un path. */
export const icono = (d, clase = '') => `<svg class="ico ${clase}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

export const ICONOS = {
  corazon: 'M12 21s-7-4.4-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.6-9.5 9-9.5 9z',
  pasos: 'M8 3c1.7 0 2.5 2 2.5 4S9.7 11 8 11 5.5 9 5.5 7 6.3 3 8 3zM6 13h4l-.5 4a2 2 0 0 1-3 0zM16 9c1.7 0 2.5 2 2.5 4s-.8 4-2.5 4-2.5-2-2.5-4 .8-4 2.5-4zM14 19h4l-.5 2a2 2 0 0 1-3 0z',
  fuego: 'M12 3s5 4.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 1.5-4s.5 2 2 2c0-4 1.5-8 1.5-8z',
  bateria: 'M3 8h15v8H3zM21 11v2M6 11h5',
  reloj: 'M8 2h8l1 4v12l-1 4H8l-1-4V6zM12 9v3l2 2',
  chat: 'M4 5h16v11H9l-5 4z',
  sos: 'M12 3l9 16H3zM12 10v4M12 17h.01',
  reporte: 'M5 3h10l4 4v14H5zM9 13h6M9 17h6M9 9h2',
  escudo: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4',
  telefono: 'M7 2h10v20H7zM11 18h2',
  check: 'M5 12l4 4 10-10',
  x: 'M6 6l12 12M18 6L6 18',
  bluetooth: 'M7 7l10 10-5 4V3l5 4L7 17',
  actividad: 'M3 12h4l3-8 4 16 3-8h4',
  gota: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  termometro: 'M10 4a2 2 0 0 1 4 0v10a4 4 0 1 1-4 0zM12 9v7',
  usuario: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  candado: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  telefonoLlamar: 'M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 6a2 2 0 0 1 2-2z',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 11v6M12 7h.01',
  salir: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11',
  flecha: 'M9 6l6 6-6 6',
  estetoscopio: 'M6 3v6a4 4 0 0 0 8 0V3M10 13v3a5 5 0 0 0 10 0v-2M20 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'
};
