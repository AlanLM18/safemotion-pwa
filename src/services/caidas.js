// Sensores del teléfono siempre activos para el paciente: acelerómetro y giroscopio vigilan caídas mientras la app
// está abierta (los pasos los cuenta el reloj). Si detecta una caída abre la confirmación de 1 minuto.
import { setState, getState } from './store.js';
import * as gyro from './gyro.js';
import { crearDetectorCaidas } from '../models/detectorCaidas.js';

const DEG = Math.PI / 180;
let handler = null, alCaer = () => {};

export const activa = () => !!handler;
/** ¿Hace falta un toque del usuario para dar permiso a los sensores? (iPhone) */
export const necesitaPermiso = () => typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';

export async function start(onCaida) {
  alCaer = onCaida ?? alCaer;
  if (handler) return true;
  if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
    setState('caidas', { activa: false, error: 'Este dispositivo no tiene sensores de movimiento' });
    return false;
  }
  try {
    if (!getState().gyro.running) await gyro.start();   // giroscopio y acelerómetro del teléfono (también la actividad)
  } catch (e) {
    setState('caidas', { activa: false, permiso: necesitaPermiso() ? 'pendiente' : 'denegado', error: e.message });
    return false;
  }
  const detector = crearDetectorCaidas((caida) => alCaer(caida));
  handler = (e) => {
    const t = e.timeStamp || performance.now();
    const r = e.rotationRate;
    if (r && r.alpha != null) detector.giro((r.beta || 0) * DEG, (r.gamma || 0) * DEG, (r.alpha || 0) * DEG, t);
    const a = e.accelerationIncludingGravity;
    if (a && a.x != null) detector.acel(a.x, a.y, a.z, t);
  };
  window.addEventListener('devicemotion', handler);
  setState('caidas', { activa: true, permiso: 'concedido', error: null });
  return true;
}

export function stop() {
  if (handler) window.removeEventListener('devicemotion', handler);
  handler = null;
  gyro.stop();
  setState('caidas', { activa: false });
}
