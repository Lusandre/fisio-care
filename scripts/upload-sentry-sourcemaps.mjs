import { execFileSync } from 'node:child_process';
import { readdirSync, unlinkSync } from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist/fisio/browser');
const org = process.env['SENTRY_ORG'] || 'lusandre-sx';
const project = process.env['SENTRY_PROJECT'] || 'fisiocare-web';
const release = process.env['SENTRY_RELEASE'] || 'fisiocare-web@1.0.0';

function collectMapFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectMapFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.map')) {
      results.push(fullPath);
    }
  }
  return results;
}

function removeMapFiles(dir) {
  const maps = collectMapFiles(dir);
  for (const mapFile of maps) {
    unlinkSync(mapFile);
  }
  return maps.length;
}

const authToken = process.env['SENTRY_AUTH_TOKEN'];
const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';

try {
  if (!authToken) {
    console.log(
      '[sentry] SENTRY_AUTH_TOKEN no configurado: se omite la subida de source maps.'
    );
  } else {
    console.log(
      `[sentry] Inyectando Debug IDs y subiendo source maps (${org}/${project} @ ${release})...`
    );
    execFileSync(npxCmd, ['sentry-cli', 'sourcemaps', 'inject', distDir], {
      stdio: 'inherit',
    });
    execFileSync(
      npxCmd,
      [
        'sentry-cli',
        'sourcemaps',
        'upload',
        '--org',
        org,
        '--project',
        project,
        '--release',
        release,
        distDir,
      ],
      { stdio: 'inherit' }
    );
    console.log('[sentry] Source maps subidos correctamente.');
  }
} finally {
  const removed = removeMapFiles(distDir);
  if (removed > 0) {
    console.log(
      `[sentry] Eliminados ${removed} archivos .map de ${path.relative(process.cwd(), distDir)} para no exponerlos públicamente.`
    );
  }
}
