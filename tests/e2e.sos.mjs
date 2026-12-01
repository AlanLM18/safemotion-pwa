// E2E del SOS como funciona en SafeMotion: el paciente pide ayuda → recepción lo canaliza con el doctor de turno →
// el doctor lo atiende. En cada paso el paciente recibe un aviso y ve el avance en Mi reloj.
// Incluye el caso que fallaba: un SOS viejo (05/11) que nadie cerró ya no impide que el nuevo llegue a recepción.
// Solo con el emulador:  npx firebase-tools@14 emulators:exec --only auth,firestore --project demo-safemotion "node tests/e2e.sos.mjs"
import { createServer } from 'vite';
import puppeteer, { KnownDevices } from 'puppeteer-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { createFirebaseApi } from '../src/services/apiFirebase.js';
import { entornoFirebase, prepararEmulador } from './support/firebaseCuentas.js';

const ent = entornoFirebase();
if (!ent.emulador) { console.error('Esta prueba escribe SOS: solo se ejecuta con el emulador.'); process.exit(2); }
await prepararEmulador(ent);
const C = ent.cuentas;
const OUT = new URL('../docs/reloj-pixel-watch/sos/', import.meta.url);
await mkdir(OUT, { recursive: true });

Object.assign(process.env, {
  VITE_API_URL: '', VITE_FIREBASE_API_KEY: ent.config.apiKey, VITE_FIREBASE_PROJECT_ID: ent.config.projectId, VITE_FIREBASE_AUTH_DOMAIN: ent.config.authDomain,
  VITE_FIREBASE_EMULADOR: '1', VITE_FIREBASE_EMULADOR_AUTH: ent.emulador.auth, VITE_FIREBASE_EMULADOR_FIRESTORE: ent.emulador.firestore
});
const server = await createServer({ server: { port: 5196, strictPort: true, hmr: false }, logLevel: 'error' });
await server.listen();
const BASE = 'http://localhost:5196/';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const resultados = [];
const paso = async (id, nombre, fn) => {
  const t0 = Date.now();
  try { const obs = await fn(); resultados.push({ id, nombre, resultado: 'Aprobado', observacion: obs, ms: Date.now() - t0 }); console.log(`✔ ${id} ${nombre}\n    ${obs}`); }
  catch (e) { resultados.push({ id, nombre, resultado: 'Fallido', observacion: e.message }); console.log(`✖ ${id} ${nombre}\n    ${e.message}`); }
};
const exigir = (c, m) => { if (!c) throw new Error(m); };

// Verificador (fuera de los dispositivos)
const v = {};
for (const k of ['juan', 'laura', 'ana', 'admin']) { v[k] = createFirebaseApi({ config: ent.config, emulador: ent.emulador, nombre: `v-${k}` }); await v[k].login(C[k].pin); }
const uid = (k) => v[k].auth.currentUser.uid;

// Estado inicial: sin SOS activos, y un SOS VIEJO de Juan (05/11) que quedó CANALIZADO sin cerrar, como en el proyecto real.
for (const e of await v.juan.emergencias()) {
  if (e.estado === 'ABIERTA') await v.laura.canalizarEmergencia(e.id, uid('ana'));
  if (e.estado !== 'ATENDIDA') await v.admin.atenderEmergencia(e.id);
}
const viejo = 'sos-viejo-0511';
await fetch(`http://${ent.emulador.firestore}/v1/projects/${ent.config.projectId}/databases/(default)/documents/emergencias/${viejo}`, {
  method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
  body: JSON.stringify({ fields: {
    pacienteId: { stringValue: uid('juan') }, paciente: { stringValue: 'Juan Pérez' }, fecha: { timestampValue: '2026-11-05T23:26:42Z' },
    latitud: { nullValue: null }, longitud: { nullValue: null }, frecuenciaCardiaca: { integerValue: '72' }, spo2: { integerValue: '98' }, temperatura: { doubleValue: 36.5 },
    estado: { stringValue: 'CANALIZADA' }, canalizadaA: { stringValue: uid('ana') }, canalizadaANombre: { stringValue: 'Dra. Ana Torres' }, version: { integerValue: '1' } } })
});

async function telefono(letra, modelo) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  const m = KnownDevices[modelo];
  await page.emulate({ userAgent: m.userAgent, viewport: { ...m.viewport, deviceScaleFactor: 2 } });
  page.on('dialog', (d) => d.accept());
  await page.goto(BASE, { waitUntil: 'load' });
  return { letra, page };
}
async function entrar(d, pin) {
  await d.page.bringToFront();
  await d.page.waitForSelector('input[name=pin]');
  await d.page.type('input[name=pin]', pin);
  await d.page.click('#go');
  await d.page.waitForFunction(() => location.hash !== '#/login', { timeout: 15000 });
  await sleep(800);
}
const ir = async (d, h) => { await d.page.bringToFront(); await d.page.evaluate((x) => { location.hash = x; }, h); await sleep(600); };
const esperarTexto = async (d, sel, t, timeout = 25000) => { await d.page.bringToFront(); await d.page.waitForFunction((s, x) => document.querySelector(s)?.textContent.includes(x), { timeout, polling: 200 }, sel, t); };
const foto = async (d, nombre) => { await d.page.bringToFront(); await sleep(300); await d.page.screenshot({ path: new URL(`${nombre}.png`, OUT).pathname.slice(1) }); return `${nombre}.png`; };

let A, B, D, nuevo;
try {
  A = await telefono('A', 'Pixel 5'); B = await telefono('B', 'Galaxy S9+'); D = await telefono('D', 'Pixel 4');
  await entrar(A, C.juan.pin); await entrar(B, C.laura.pin); await entrar(D, C.ana.pin);

  await paso('SOS-01', 'El paciente pide SOS desde Mi reloj y recibe el mensaje de que recepción lo recibió', async () => {
    exigir((await A.page.evaluate(() => location.hash)) === '#/dispositivo', 'el paciente no entró a Mi reloj');
    await A.page.$eval('#sos', (b) => b.scrollIntoView({ block: 'center' }));
    await A.page.click('#sos');
    await A.page.waitForSelector('dialog #ok');
    await A.page.click('dialog #ok');
    await A.page.waitForFunction(() => { const t = document.querySelector('dialog #st')?.textContent ?? ''; return t && t !== 'Enviando...'; }, { timeout: 20000 });
    const t = await A.page.$eval('dialog #st', (e) => e.textContent);
    await foto(A, '1-paciente-envia-sos');
    exigir(t.includes('recepción ya la recibió y te canalizará con el doctor de turno'), `mensaje: ${t}`);
    nuevo = (await v.juan.emergencias()).find((e) => e.estado === 'ABIERTA');
    exigir(nuevo && nuevo.id !== viejo, 'no se creó un SOS nuevo');
    return `"${t.trim()}" · SOS nuevo ${nuevo.id} en ABIERTA (el viejo del 05/11 ya no lo bloqueó)`;
  });

  await paso('SOS-02', 'Mi reloj muestra el avance: recepción recibió el SOS', async () => {
    await A.page.evaluate(() => document.querySelector('dialog')?.close());
    await esperarTexto(A, '#sos-av', 'Recepción recibió tu SOS');
    await foto(A, '2-paciente-avance-recibido');
    return 'Tarjeta "Tu SOS está en curso" con el primer paso marcado';
  });

  await paso('SOS-03', 'Recepción ve el SOS y lo canaliza con el doctor de turno', async () => {
    await ir(B, '/recepcion');
    await B.page.waitForSelector(`[data-canalizar="${nuevo.id}"]`, { timeout: 20000 });
    await B.page.select(`li[data-id="${nuevo.id}"] select`, uid('ana'));
    await foto(B, '3-recepcion-canaliza');
    await B.page.click(`[data-canalizar="${nuevo.id}"]`);
    await B.page.waitForSelector('.toast', { timeout: 20000 });
    const e = (await v.juan.emergencias()).find((x) => x.id === nuevo.id);
    exigir(e.estado === 'CANALIZADA' && e.canalizadaANombre === 'Dra. Ana Torres', `${e.estado} ${e.canalizadaANombre}`);
    return `Recepción: "${await B.page.$eval('.toast', (x) => x.textContent)}"`;
  });

  await paso('SOS-04', 'El paciente recibe el aviso "Recepción te canalizó con Dra. Ana Torres" y lo ve en Mi reloj y en el chat', async () => {
    await esperarTexto(A, '.toasts', 'Recepción te canalizó con Dra. Ana Torres');
    await esperarTexto(A, '#sos-av', 'Canalizado con Dra. Ana Torres');
    await foto(A, '4-paciente-canalizado');
    await ir(A, '/doctor');
    await esperarTexto(A, '#msgs', 'canalizó tu solicitud');
    await esperarTexto(A, '#emg', 'Canalizado con Dra. Ana Torres');
    await foto(A, '5-paciente-chat-canalizado');
    return 'Aviso en pantalla, paso 2 marcado en Mi reloj, mensaje de recepción en el chat y estado en Doctor';
  });

  await paso('SOS-05', 'La doctora atiende el SOS y el paciente recibe "Dra. Ana Torres atendió tu SOS"', async () => {
    await ir(D, `/consultas?p=${uid('juan')}`);
    await D.page.waitForSelector('#atender', { timeout: 20000 });
    await foto(D, '6-doctora-ve-sos');
    await D.page.click('#atender');
    await ir(A, '/dispositivo');
    await esperarTexto(A, '.toasts', 'Dra. Ana Torres atendió tu SOS');
    await esperarTexto(A, '#sos-av', 'Tu SOS fue atendido');
    await foto(A, '7-paciente-atendido');
    const e = (await v.juan.emergencias()).find((x) => x.id === nuevo.id);
    exigir(e.estado === 'ATENDIDA' && e.version === 2, `${e.estado} v${e.version}`);
    return 'ATENDIDA, versión 2; el paciente vio el aviso y los tres pasos completos';
  });

  await paso('SOS-06', 'Pedir SOS dos veces seguidas no duplica (dentro de las 6 h)', async () => {
    const a = await v.juan.crearEmergencia({});
    const b = await v.juan.crearEmergencia({});
    exigir(!a.duplicada && b.duplicada && a.id === b.id, `${a.id}/${b.id} duplicada=${b.duplicada}`);
    await v.laura.canalizarEmergencia(a.id, uid('ana')); await v.admin.atenderEmergencia(a.id);
    return `El segundo devolvió el mismo SOS (duplicada: true): ${a.id}`;
  });
} finally {
  await writeFile(new URL('resultados-sos.json', OUT), JSON.stringify({ fecha: new Date().toISOString(), modo: 'emulador', resultados }, null, 2));
  await browser.close(); await server.close();
  const fallidos = resultados.filter((r) => r.resultado !== 'Aprobado').length;
  console.log(`\n${resultados.length - fallidos}/${resultados.length} aprobados`);
  process.exit(fallidos ? 1 : 0);
}
