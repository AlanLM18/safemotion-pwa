// Seguimiento del SOS del paciente: consulta su emergencia cada 5 s y le avisa cada paso, en cualquier pantalla:
//   ABIERTA     → "Recepción recibió tu SOS"
//   CANALIZADA  → "Recepción te canalizó con <doctor de turno>"
//   ATENDIDA    → "<doctor> atendió tu SOS"
// Mi reloj muestra el avance con estos mismos pasos (estado 'sos' en store.js).
import { api } from './api.js';
import { getSession } from './auth.js';
import { setState } from './store.js';
import { toast } from './toast.js';
import { ESTADO_SOS, sosVigente } from '../models/emergencia.js';

const CADA_MS = 5000;
const MOSTRAR_ATENDIDA_MS = 30 * 60 * 1000;   // el SOS atendido se sigue mostrando 30 min

let timer = null, previo = null;

/** El SOS que le importa al paciente: el vigente, o uno atendido hace poco. */
export function sosDelPaciente(lista, ahora = Date.now()) {
  const ordenadas = [...(lista ?? [])].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  return ordenadas.find((e) => sosVigente(e, ahora))
    ?? ordenadas.find((e) => e.estado === ESTADO_SOS.ATENDIDA && ahora - Date.parse(e.fechaAtencion ?? e.fecha) < MOSTRAR_ATENDIDA_MS)
    ?? null;
}

/** Aviso para el paciente cuando su SOS cambia de estado (null si no cambió). */
export function avisoDeCambio(antes, ahora) {
  if (!ahora || (antes && antes.id === ahora.id && antes.estado === ahora.estado)) return null;
  if (antes && antes.id !== ahora.id && ahora.estado === ESTADO_SOS.ATENDIDA) return null;   // uno viejo ya cerrado
  if (ahora.estado === ESTADO_SOS.ABIERTA) return null;   // el paciente ya vio "recepción ya la recibió" al enviarlo
  if (ahora.estado === ESTADO_SOS.CANALIZADA) return { texto: `Recepción te canalizó con ${ahora.canalizadaANombre}`, tipo: 'alerta' };
  return { texto: `${ahora.atendidaPor} atendió tu SOS`, tipo: 'ok' };
}

async function revisar() {
  const s = getSession();
  if (!s) return;
  try {
    const actual = sosDelPaciente(await api.emergencias(s.token));
    const aviso = previo === undefined ? null : avisoDeCambio(previo, actual);   // la primera consulta no avisa
    previo = actual;
    setState('sos', { actual });
    if (aviso && !location.hash.startsWith('#/doctor')) {
      toast(aviso.texto, { tipo: aviso.tipo, ms: 7000, accion: { texto: 'Ir al chat', href: '#/doctor' } });
      navigator.vibrate?.([200, 100, 200]);
    }
  } catch { /* sin conexión: se vuelve a intentar en 5 s */ }
}

export function start() {
  if (timer) return;
  previo = undefined;
  revisar();
  timer = setInterval(revisar, CADA_MS);
}

/** Después de pedir un SOS se revisa de inmediato (sin esperar los 5 s). */
export const actualizarYa = () => revisar();

export function stop() {
  clearInterval(timer); timer = null; previo = null;
  setState('sos', { actual: null });
}
