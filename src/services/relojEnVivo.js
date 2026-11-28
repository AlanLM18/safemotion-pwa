// Escucha una sola vez, para toda la app, las lecturas que manda el reloj Google Pixel Watch del paciente en sesión.
// Inicio, Mi reloj y el encabezado leen el mismo estado ('reloj' en store.js). También avisa de alertas nuevas del reloj.
import { setState } from './store.js';
import { escucharLecturas } from './lecturasNube.js';
import { ultimaDelReloj, enLinea } from '../models/lectura.js';
import { toast } from './toast.js';

let off = null;
let avisadas = new Set();   // idLocal de lecturas cuya alerta ya se avisó

export function start() {
  if (off) return;
  off = escucharLecturas({
    limite: 40,
    alCambiar: (todas) => {
      const lista = todas.filter((m) => m.fuente === 'reloj');
      const ultima = ultimaDelReloj(lista);
      setState('reloj', { cargado: true, lista, ultima, error: null });
      if (ultima?.alertas?.length && enLinea(ultima) && !avisadas.has(ultima.idLocal ?? ultima.id) && !location.hash.startsWith('#/doctor')) {
        avisadas.add(ultima.idLocal ?? ultima.id);
        toast(`Reloj: ${ultima.alertas.join(' · ')}`, { tipo: 'alerta', ms: 8000, accion: { texto: 'Hablar con un doctor', href: '#/doctor?alerta=1' } });
        navigator.vibrate?.([200, 100, 200]);
      }
    },
    alError: (e) => setState('reloj', { cargado: true, error: e?.message ?? 'Sin conexión' })
  });
}

export function stop() {
  off?.(); off = null; avisadas = new Set();
  setState('reloj', { cargado: false, lista: [], ultima: null, error: null });
}
