import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:5173';
const browserCandidates = [
  process.env.E2E_BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/microsoft-edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const executablePath = browserCandidates.find((candidate) => fs.existsSync(candidate));
if (!executablePath) {
  console.error('No se encontró Edge/Chrome. Define E2E_BROWSER_PATH con la ruta del navegador.');
  process.exit(1);
}

const errores = [];

async function visitar(page, ruta, textoEsperado) {
  await page.goto(BASE + ruta, { waitUntil: 'networkidle' });
  await page.waitForSelector('main', { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(200);
  const texto = await page.locator('body').innerText();
  assert.ok(texto.length > 100, `${ruta} no renderizó contenido`);
  if (textoEsperado) {
    assert.ok(texto.includes(textoEsperado), `${ruta} no contiene "${textoEsperado}"`);
  }
}

async function login(page, { role, usuario, password, urlEsperada }) {
  await page.goto(`${BASE}/login?role=${role}`, { waitUntil: 'networkidle' });
  await page.fill('input[autocomplete="username"]', usuario);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL(`**${urlEsperada}`, { timeout: 10000 });
  await page.waitForTimeout(300);
}

const browser = await chromium.launch({ executablePath, headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.on('pageerror', (error) => errores.push(`PAGEERROR: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errores.push(`CONSOLE: ${message.text()}`);
  });

  await page.goto(`${BASE}/inicio`, { waitUntil: 'networkidle' });
  assert.match(page.url(), /\/login$/, 'Sin sesión debe redirigir a /login');

  await login(page, { role: 'cliente', usuario: 'roberto.vega@correo.mx', password: 'jeep1234', urlEsperada: '/inicio' });
  await visitar(page, '/inicio', 'Mi garaje');
  await visitar(page, '/aceite', 'Control de cambios de aceite');
  await visitar(page, '/gastos', 'Gastos de mantenimiento');
  await visitar(page, '/historial', 'Historial de reparaciones');
  await visitar(page, '/proceso/1', 'Proceso');
  await visitar(page, '/cotizacion/1', 'cotización');
  await visitar(page, '/chat/1');
  await visitar(page, '/inspeccion/1', 'Inspección');
  await page.goto(`${BASE}/asesor`, { waitUntil: 'networkidle' });
  assert.match(page.url(), /\/inicio$/, 'Cliente no debe acceder a /asesor');

  await page.evaluate(() => localStorage.clear());
  await login(page, { role: 'empleado', usuario: 'EMP-042', password: '1234', urlEsperada: '/asesor' });
  await visitar(page, '/asesor', 'Órdenes de servicio activas');
  await visitar(page, '/asesor/ordenes', 'Órdenes de servicio');
  await visitar(page, '/asesor/vehiculos', 'Vehículos registrados');
  await visitar(page, '/asesor/registrar-vehiculo', 'Registrar vehículo');
  await visitar(page, '/asesor/cobros', 'Cobros y recibos');
  await visitar(page, '/proceso/1', 'En proceso');
  await visitar(page, '/cotizacion/2', 'Aprobar cotización');
  await visitar(page, '/inspeccion/1', 'Inspección');
  await visitar(page, '/chat/1');
  await page.goto(`${BASE}/inicio`, { waitUntil: 'networkidle' });
  assert.match(page.url(), /\/asesor$/, 'Asesor no debe acceder a /inicio');

  await visitar(page, '/asesor/cobros', 'Cobros y recibos');
  const trigger = page.locator('button:has-text("Registrar pago")').first();
  await trigger.focus();
  await trigger.click();
  await page.waitForSelector('[role="dialog"]', { timeout: 5000 });
  const modalAbierto = await page.evaluate(() => ({
    activeTag: document.activeElement?.tagName,
    overflow: document.body.style.overflow,
  }));
  assert.equal(modalAbierto.activeTag, 'INPUT', 'El foco inicial debe estar en el monto');
  assert.equal(modalAbierto.overflow, 'hidden', 'El fondo no debe hacer scroll con el modal abierto');

  const botones = page.locator('[role="dialog"] button');
  await botones.nth((await botones.count()) - 1).focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Cerrar', 'Tab debe ciclar al inicio del modal');
  await page.keyboard.press('Shift+Tab');
  assert.equal((await page.evaluate(() => document.activeElement?.textContent?.trim())), 'Confirmar pago', 'Shift+Tab debe ciclar al final del modal');

  await page.keyboard.press('Escape');
  await page.waitForSelector('[role="dialog"]', { state: 'detached', timeout: 3000 });
  const modalCerrado = await page.evaluate(() => ({
    activeTag: document.activeElement?.tagName,
    activeText: document.activeElement?.textContent?.trim(),
    overflow: document.body.style.overflow,
  }));
  assert.equal(modalCerrado.activeTag, 'BUTTON', 'Escape debe devolver el foco al botón que abrió el modal');
  assert.equal(modalCerrado.activeText, 'Registrar pago');
  assert.notEqual(modalCerrado.overflow, 'hidden', 'Escape debe restaurar el scroll del fondo');

  await page.evaluate(() => localStorage.clear());
  await visitar(page, '/login?role=cliente', 'Acceso de Propietario');
  await visitar(page, '/recuperar', 'Restablecer clave');
  await visitar(page, '/registrar-cliente', 'Activar acceso');

  assert.deepEqual(errores, [], `Errores de consola/navegador:\n${errores.join('\n')}`);
  console.log('E2E OK: guards, 18 rutas dueño/asesor, modal accesible (foco, Tab, Escape) y públicas.');
} finally {
  await browser.close();
}
