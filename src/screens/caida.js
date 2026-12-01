// Confirmación de caída detectada por los sensores del teléfono: el paciente tiene 1 minuto para responder.
// Si no responde, el SOS se envía solo a recepción para que lo canalice con un doctor.
import { pedirAyuda } from '../services/sos.js';
import { toast } from '../services/toast.js';
import { MSG } from '../config.js';
import { actualizarYa } from '../services/sosPaciente.js';

export const ESPERA_S = 60;
let abierta = null;

export function abrirCaida({ impactoG, giro } = {}) {
  if (abierta) return abierta;   // ya hay una confirmación en pantalla
  const d = document.createElement('dialog');
  d.className = 'sos-dialog caida-dialog';
  const r = 54, c = 2 * Math.PI * r;
  d.innerHTML = `
    <div class="cuenta">
      <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="fondo" cx="60" cy="60" r="${r}"/>
        <circle class="avance" id="arco" cx="60" cy="60" r="${r}" stroke-dasharray="${c} ${c}" transform="rotate(-90 60 60)"/></svg>
      <strong id="seg">${ESPERA_S}</strong><span>segundos</span>
    </div>
    <h2>¿Te caíste?</h2>
    <p>Detectamos un golpe fuerte con un giro brusco${impactoG ? ` (${impactoG} g)` : ''}. Si no respondes en 1 minuto pediremos ayuda a recepción con tu ubicación.</p>
    <div class="botones-caida">
      <button class="btn ok-grande" id="bien">Estoy bien</button>
      <button class="btn sos" id="ayuda">Pedir ayuda ahora</button>
    </div>
    <a class="btn ghost" href="tel:911">Llamar al 911</a>
    <p class="small" id="st" aria-live="assertive"></p>`;
  document.body.append(d);
  abierta = d;
  const $ = (id) => d.querySelector('#' + id);
  let restantes = ESPERA_S, enviado = false;
  navigator.vibrate?.([400, 200, 400]);

  const cerrar = () => { clearInterval(timer); d.close(); };
  const enviar = async (automatico) => {
    if (enviado) return;
    enviado = true;
    clearInterval(timer);
    $('bien').disabled = true; $('ayuda').disabled = true;
    $('st').className = 'small'; $('st').textContent = 'Pidiendo ayuda…';
    try {
      const e = await pedirAyuda();
      $('st').textContent = e.duplicada ? 'Ya tenías una solicitud abierta: recepción ya está avisada.'
        : `Ayuda solicitada${automatico ? ' (no respondiste en 1 minuto)' : ''}: recepción ya la recibió y te canalizará con el doctor de turno.`;
      toast('SOS enviado a recepción', { tipo: 'alerta' });
      actualizarYa();
      $('ayuda').textContent = 'Ir al chat'; $('ayuda').disabled = false;
      $('ayuda').onclick = () => { cerrar(); location.hash = '/doctor'; };
    } catch {
      enviado = false;
      $('st').className = 'error small'; $('st').textContent = `${MSG.error} Si es una emergencia, llama al 911.`;
      $('ayuda').disabled = false;
    }
  };
  const timer = setInterval(() => {
    restantes--;
    $('seg').textContent = Math.max(0, restantes);
    $('arco').setAttribute('stroke-dasharray', `${(restantes / ESPERA_S) * c} ${c}`);
    if (restantes % 10 === 0) navigator.vibrate?.(300);
    if (restantes <= 0) enviar(true);
  }, 1000);

  $('bien').addEventListener('click', () => { cerrar(); toast('Qué bueno. Seguimos al pendiente.', { tipo: 'ok' }); });
  $('ayuda').addEventListener('click', () => enviar(false));
  d.addEventListener('cancel', (e) => e.preventDefault());   // Escape no la cierra: hay que responder
  d.addEventListener('close', () => { clearInterval(timer); d.remove(); abierta = null; });
  d.dataset.giro = giro ?? '';
  d.showModal();
  return d;
}
