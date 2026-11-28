// Botón SOS: manda al médico de guardia la ubicación (si el usuario la permite) y los últimos signos vitales.
// La app no llama a una ambulancia por sí sola; por eso la pantalla también ofrece llamar al 911.
import { api } from './api.js';
import { getSession, expireSession } from './auth.js';
import { getState } from './store.js';
import { datosEmergencia } from '../models/chat.js';
import { enLinea } from '../models/lectura.js';

function ubicacion(timeout = 5000) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition((p) => resolve(p.coords), () => resolve(null),
      { enableHighAccuracy: true, timeout, maximumAge: 60_000 });
  });
}

export async function pedirAyuda() {
  const s = getSession();
  if (!s) throw new Error('Sin sesión');
  const pos = await ubicacion();
  const { wearable: w, reloj } = getState();
  // Signos del wearable Bluetooth si está conectado; si no, el último pulso del reloj Pixel Watch (si es reciente)
  const r = reloj?.ultima && enLinea(reloj.ultima) ? { heartRate: reloj.ultima.frecuenciaCardiaca, spo2: null, temperature: null } : null;
  try {
    const e = await api.crearEmergencia(datosEmergencia(w.connected ? w : r, pos), s.token);
    navigator.vibrate?.(400);
    return e;
  } catch (err) {
    if (err.status === 401) expireSession();
    throw err;
  }
}
