import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT_DIR = process.cwd();
const ASSETS_DIR = path.join(ROOT_DIR, 'docs', 'manual-usuario', 'assets');
const BASE_URL = process.env['FISIO_BASE_URL'] ?? 'http://localhost:4200';

function loadEnvFile() {
  const envPath = path.join(ROOT_DIR, '.env.manual');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

async function isServerUp(url) {
  try {
    const res = await fetch(url);
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForServer(url, timeoutMs = 90000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await isServerUp(url)) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

async function annotateElement(page, selector, label) {
  const locator = page.locator(selector).first();
  if ((await locator.count()) === 0) return;
  const rect = await locator.boundingBox();
  if (!rect) return;

  await page.evaluate(
    ({ box, text }) => {
      const overlay = document.createElement('div');
      overlay.setAttribute('data-manual-annotation', 'true');
      overlay.style.cssText = [
        'position: fixed',
        `top: ${Math.max(4, box.y - 4)}px`,
        `left: ${Math.max(4, box.x - 4)}px`,
        `width: ${box.width + 8}px`,
        `height: ${box.height + 8}px`,
        'border: 3px solid #e11d48',
        'border-radius: 12px',
        'pointer-events: none',
        'z-index: 99999',
        'box-shadow: 0 0 0 4px rgba(225, 29, 72, 0.15)',
      ].join(';');

      const badge = document.createElement('div');
      badge.textContent = text;
      badge.style.cssText = [
        'position: absolute',
        'top: -28px',
        'left: 0',
        'background: #e11d48',
        'color: #ffffff',
        'font-family: system-ui, sans-serif',
        'font-size: 11px',
        'font-weight: 700',
        'padding: 3px 8px',
        'border-radius: 6px',
        'white-space: nowrap',
      ].join(';');

      overlay.appendChild(badge);
      document.body.appendChild(overlay);
    },
    { box: rect, text: label },
  );
}

async function clearAnnotations(page) {
  await page.evaluate(() => {
    document.querySelectorAll('[data-manual-annotation="true"]').forEach((el) => el.remove());
  });
}

async function captureScreen(page, routePath, filename, options = {}) {
  const { annotation } = options;
  await page.goto(`${BASE_URL}${routePath}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);

  if (annotation) {
    await annotateElement(page, annotation.selector, annotation.label);
  }

  const outPath = path.join(ASSETS_DIR, filename);
  await page.screenshot({ path: outPath, fullPage: false });
  await clearAnnotations(page);
  console.log(`✔ Captura guardada: docs/manual-usuario/assets/${filename}`);
}

async function main() {
  loadEnvFile();
  fs.mkdirSync(ASSETS_DIR, { recursive: true });

  const email = process.env['FISIO_MANUAL_EMAIL'] ?? '';
  const password = process.env['FISIO_MANUAL_PASSWORD'] ?? '';
  if (!email || !password) {
    console.error(
      'Faltan credenciales. Define FISIO_MANUAL_EMAIL y FISIO_MANUAL_PASSWORD en .env.manual (usa .env.manual.example como guía).',
    );
    process.exit(1);
  }

  let serverProcess = null;
  const alreadyRunning = await isServerUp(BASE_URL);
  if (!alreadyRunning) {
    console.log('Iniciando servidor Angular temporal en http://localhost:4200...');
    serverProcess = spawn('npx', ['ng', 'serve', '--port', '4200'], {
      cwd: ROOT_DIR,
      shell: true,
      stdio: 'ignore',
    });
    const ready = await waitForServer(BASE_URL);
    if (!ready) {
      serverProcess.kill();
      throw new Error('Tiempo agotado esperando a ng serve en http://localhost:4200');
    }
  }

  const browser = await chromium.launch({ headless: true });

  try {
    // 1. Desktop (1280x800)
    const desktopCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await desktopCtx.newPage();

    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    await page.fill('#login-email', email);
    await page.fill('#login-password', password);
    await page.click('button[type="submit"]');
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });
    await page.waitForTimeout(1200);

    await captureScreen(page, '/agenda', '01-agenda-desktop.png');
    await captureScreen(page, '/estacion', '02-estacion-desktop.png');
    await captureScreen(page, '/pacientes', '03-pacientes-desktop.png');
    await captureScreen(page, '/presupuestos', '04-presupuestos-desktop.png', {
      annotation: {
        selector: 'button:has-text("Crear presupuesto")',
        label: '1. Crear nuevo presupuesto',
      },
    });
    await captureScreen(page, '/caja', '05-caja-desktop.png', {
      annotation: {
        selector: 'button:has-text("+ Pago mixto")',
        label: 'Pago simple o mixto USD / Bs',
      },
    });

    // 2. Móvil (390x844) reutilizando la sesión autenticada
    const storageState = await desktopCtx.storageState();
    await desktopCtx.close();

    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      storageState,
    });
    const mobilePage = await mobileCtx.newPage();

    await captureScreen(mobilePage, '/agenda', '01-agenda-mobile.png');
    await captureScreen(mobilePage, '/estacion', '02-estacion-mobile.png');
    await captureScreen(mobilePage, '/presupuestos', '04-presupuestos-mobile.png');
    await captureScreen(mobilePage, '/caja', '05-caja-mobile.png');

    await mobileCtx.close();
    console.log('\nTodas las capturas del manual fueron generadas.');
  } finally {
    await browser.close();
    if (serverProcess) {
      serverProcess.kill();
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
