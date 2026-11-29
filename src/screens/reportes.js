// Reportes diarios del reloj (lote por día), con su análisis y la gráfica por hora.
// Los usan Historial (el paciente) y Consultas (el doctor revisando a un paciente).
import { escucharReportes } from '../services/lecturasNube.js';
import { analizarReporte, fechaDelReporte, duracionTexto, zonaFc, TEXTO_ZONA, META_PASOS } from '../models/reporte.js';
import { barrasPorHora, icono, ICONOS } from '../ui/graficas.js';
import { esc, fmtHora } from '../util.js';

function tarjeta(r, abierta) {
  const a = analizarReporte(r);
  const zona = zonaFc(r.fcPromedio);
  return `
    <details class="reporte ${a.estado}" ${abierta ? 'open' : ''}>
      <summary>
        <div class="rep-fecha"><strong>${esc(fechaDelReporte(r.fecha))}</strong>
          <span class="muted small">${r.final ? 'Día cerrado' : 'En curso · se actualiza cada 5 min'}${r.ultimaLectura ? ` · hasta ${fmtHora(r.ultimaLectura)}` : ''}</span></div>
        <span class="rep-estado ${a.estado}">${a.estado === 'bien' ? icono(ICONOS.check) : icono(ICONOS.sos)}${esc(a.titulo)}</span>
      </summary>
      <div class="rep-numeros">
        <div class="rep-fc z-${zona}"><span class="k">Promedio</span><strong>${r.fcPromedio ?? '--'}</strong><small>bpm · ${TEXTO_ZONA[zona]}</small></div>
        <div><span class="k">Mín – máx</span><strong>${r.fcMin ?? '--'}–${r.fcMax ?? '--'}</strong><small>bpm</small></div>
        <div><span class="k">En reposo</span><strong>${r.fcReposo ?? '--'}</strong><small>bpm</small></div>
        <div><span class="k">Pasos</span><strong>${(r.pasos ?? 0).toLocaleString('es-MX')}</strong><small>${Math.round(((r.pasos ?? 0) / META_PASOS) * 100)} % de la meta</small></div>
        <div><span class="k">Calorías</span><strong>${r.calorias ?? 0}</strong><small>kcal</small></div>
        <div><span class="k">Con el reloj</span><strong>${duracionTexto(r.minutosConReloj)}</strong><small>${r.lecturas ?? 0} lecturas</small></div>
      </div>
      <div class="rep-grafica"><span class="k">Frecuencia cardiaca por hora</span>${barrasPorHora(r.fcPorHora)}
        <div class="leyenda"><span class="z-normal">Normal</span><span class="z-elevada">Elevada</span><span class="z-alta">Alta</span><span class="z-baja">Baja</span></div></div>
      <ul class="rep-analisis">${a.puntos.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
    </details>`;
}

export function mountReportes(caja, { pacienteId = null, vacio = 'Tu reloj todavía no ha enviado reportes. Se crean solos mientras lo traes puesto.' } = {}) {
  caja.innerHTML = '<p class="muted small">Cargando reportes…</p>';
  return escucharReportes({
    pacienteId, limite: 14,
    alCambiar: (lista) => {
      caja.innerHTML = lista.length ? lista.map((r, i) => tarjeta(r, i === 0)).join('')
        : `<div class="vacio-ilustrado">${icono(ICONOS.reporte)}<p>${esc(vacio)}</p></div>`;
    },
    // 403: todavía no hay permiso de leer reportes (p. ej. reglas sin publicar): para el usuario es lo mismo que no tener reportes
    alError: (e) => {
      caja.innerHTML = e?.status === 403 ? `<div class="vacio-ilustrado">${icono(ICONOS.reporte)}<p>${esc(vacio)}</p></div>`
        : '<p class="error small">No se pudieron consultar los reportes. Revisa tu conexión.</p>';
    }
  });
}
