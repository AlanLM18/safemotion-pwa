// SOS del paciente: primero lo recibe recepción, que lo canaliza al doctor de guardia, y el doctor lo atiende.
// ABIERTA -> CANALIZADA -> ATENDIDA. Cada cambio sube "version" (sirve para detectar cambios simultáneos).
export const ESTADO_SOS = { ABIERTA: 'ABIERTA', CANALIZADA: 'CANALIZADA', ATENDIDA: 'ATENDIDA' };

// Un SOS activo (ABIERTA o CANALIZADA) evita que se cree otro igual, pero solo durante 6 horas: un SOS viejo que
// nadie cerró no debe impedir que una emergencia nueva llegue a recepción.
export const VIGENCIA_SOS_MS = 6 * 60 * 60 * 1000;
export const esActiva = (e) => e?.estado === ESTADO_SOS.ABIERTA || e?.estado === ESTADO_SOS.CANALIZADA;
export function sosVigente(e, ahora = Date.now()) {
  if (!esActiva(e)) return false;
  const t = Date.parse(e.fecha);
  return Number.isNaN(t) || ahora - t < VIGENCIA_SOS_MS;
}

/** Pasos del SOS para mostrarle al paciente cómo va: enviado → canalizado con el doctor → atendido. */
export function pasosSos(e) {
  const n = e?.estado === ESTADO_SOS.ATENDIDA ? 3 : e?.estado === ESTADO_SOS.CANALIZADA ? 2 : 1;
  return [
    { titulo: 'Recepción recibió tu SOS', detalle: 'Te están asignando al doctor de turno', hecho: n >= 1 },
    { titulo: n >= 2 ? `Canalizado con ${e.canalizadaANombre}` : 'Canalizar con el doctor de turno', detalle: n >= 2 ? 'Tu doctor ya tiene tu caso' : 'En espera', hecho: n >= 2 },
    { titulo: n >= 3 ? `Atendido por ${e.atendidaPor}` : 'Atención del doctor', detalle: n >= 3 ? 'Sigue sus indicaciones en el chat' : 'En espera', hecho: n >= 3 }
  ];
}

export function textoEstado(e) {
  if (!e) return '';
  if (e.estado === ESTADO_SOS.ABIERTA) return 'Recibido en recepción';
  if (e.estado === ESTADO_SOS.CANALIZADA) return `Canalizado con ${e.canalizadaANombre}`;
  return `Atendido por ${e.atendidaPor}`;
}

export const mensajeCanalizada = (doctor) => `Recepción canalizó tu solicitud de ayuda con ${doctor}. En un momento te atiende.`;

// El doctor pide una ambulancia desde el chat. Es una simulación: no se avisa a ningún servicio real.
export const PREFIJO_AMBULANCIA = '🚑 AMBULANCIA EN CAMINO';
export function mensajeAmbulancia(doctor, sos = null, minutos = 10) {
  const destino = sos?.latitud != null ? `a la ubicación de tu SOS (${sos.latitud.toFixed(4)}, ${sos.longitud.toFixed(4)})` : 'a tu domicilio registrado';
  return `${PREFIJO_AMBULANCIA} · ${doctor} solicitó una ambulancia; va ${destino}. Llegada estimada: ${minutos} min. `
    + 'Mantén la calma, no te muevas si te sientes mal y quédate en este chat. (Simulación: no se avisó a ningún servicio real.)';
}
export const esMensajeAmbulancia = (texto) => String(texto ?? '').startsWith(PREFIJO_AMBULANCIA);
export const mensajeAtendida = (doctor) => `Tu solicitud de ayuda fue atendida por ${doctor}. Mantente en este chat.`;

// Recepción ve primero lo pendiente de canalizar, luego lo canalizado y al final lo atendido; dentro, lo más reciente.
export function ordenarParaRecepcion(lista) {
  const peso = { ABIERTA: 0, CANALIZADA: 1, ATENDIDA: 2 };
  return [...lista].sort((a, b) => peso[a.estado] - peso[b.estado] || String(b.fecha).localeCompare(String(a.fecha)));
}

// Signos que acompañan al SOS, en una sola línea (lo que no mandó el wearable no aparece).
export const signosDe = (e) => [
  e.frecuenciaCardiaca != null && `FC ${e.frecuenciaCardiaca} bpm`,
  e.spo2 != null && `SpO₂ ${e.spo2} %`,
  e.temperatura != null && `${e.temperatura} °C`
].filter(Boolean).join(' · ');
