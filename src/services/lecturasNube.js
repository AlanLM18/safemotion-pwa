// Lecturas que ya están en la base de datos (las del reloj Pixel Watch y las que envió este teléfono).
// Con Firebase llegan en tiempo real; con la API REST o el modo simulado se consultan cada 5 s.
import { api } from './api.js';
import { getSession } from './auth.js';

const CONSULTA_MS = 5000;

/**
 * Escucha las lecturas más recientes de un paciente (null = el usuario en sesión).
 * alCambiar(lista) recibe las lecturas de la más nueva a la más vieja. Devuelve la función para dejar de escuchar.
 */
export function escucharLecturas({ pacienteId = null, limite = 20, alCambiar, alError = () => {} }) {
  if (api.firebase) {
    const off = Promise.resolve(api.escucharMediciones(pacienteId, limite, alCambiar, alError));
    return () => { off.then((f) => typeof f === 'function' && f()).catch(() => {}); };
  }
  let vivo = true;
  const consultar = async () => {
    try {
      const token = getSession()?.token;
      const lista = pacienteId == null
        ? await api.historial(token, limite)
        : [await api.ultimaMedicion?.(pacienteId, token)].filter(Boolean);
      if (vivo) alCambiar(lista ?? []);
    } catch (e) { if (vivo) alError(e); }
  };
  consultar();
  const timer = setInterval(consultar, CONSULTA_MS);
  return () => { vivo = false; clearInterval(timer); };
}

/** Reportes diarios del reloj (lote por día). Solo existen en Firebase; con la API REST se muestra la lista vacía. */
export function escucharReportes({ pacienteId = null, limite = 14, alCambiar, alError = () => {} }) {
  if (!api.firebase) { alCambiar([]); return () => {}; }
  const off = Promise.resolve(api.escucharReportes(pacienteId, limite, alCambiar, alError));
  return () => { off.then((f) => typeof f === 'function' && f()).catch(() => {}); };
}
