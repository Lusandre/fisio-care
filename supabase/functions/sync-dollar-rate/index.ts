import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const DOLAR_API_URL = 'https://ve.dolarapi.com/v1/dolares';
const FETCH_TIMEOUT_MS = 10_000;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

interface DolarApiEntry {
  fuente?: string;
  nombre?: string;
  compra?: number | string | null;
  venta?: number | string | null;
  promedio?: number | string | null;
  fechaActualizacion?: string;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function parsePositiveRate(entry: DolarApiEntry): number | null {
  const candidates = [entry.promedio, entry.venta, entry.compra];
  for (const candidate of candidates) {
    if (candidate === null || candidate === undefined || candidate === '') continue;
    const numeric = typeof candidate === 'number' ? candidate : Number(candidate);
    if (Number.isFinite(numeric) && numeric > 0) {
      return Number(numeric.toFixed(4));
    }
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST' && req.method !== 'GET') {
    return jsonResponse({ ok: false, error: 'Método no permitido' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(
      { ok: false, error: 'Faltan variables de entorno SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY.' },
      500,
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  let rawEntries: unknown;
  try {
    const apiResponse = await fetch(DOLAR_API_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!apiResponse.ok) {
      return jsonResponse(
        {
          ok: false,
          error: `DolarApi respondió con estado HTTP ${apiResponse.status}.`,
        },
        502,
      );
    }

    rawEntries = await apiResponse.json();
  } catch (err) {
    const isTimeout = err instanceof DOMException && err.name === 'AbortError';
    return jsonResponse(
      {
        ok: false,
        error: isTimeout
          ? `Timeout (${FETCH_TIMEOUT_MS} ms) consultando DolarApi.`
          : `Error consultando DolarApi: ${err instanceof Error ? err.message : String(err)}`,
      },
      502,
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (!Array.isArray(rawEntries)) {
    return jsonResponse(
      { ok: false, error: 'Formato inesperado en la respuesta de DolarApi (se esperaba un arreglo).' },
      502,
    );
  }

  const officialEntry = (rawEntries as DolarApiEntry[]).find(
    (item) =>
      typeof item?.fuente === 'string' && item.fuente.trim().toLowerCase() === 'oficial',
  ) ?? (rawEntries as DolarApiEntry[]).find(
    (item) =>
      typeof item?.nombre === 'string' && item.nombre.trim().toLowerCase().includes('oficial'),
  );

  if (!officialEntry) {
    return jsonResponse(
      { ok: false, error: 'No se encontró la tasa oficial BCV en la respuesta de DolarApi.' },
      502,
    );
  }

  const validatedRate = parsePositiveRate(officialEntry);
  if (validatedRate === null) {
    return jsonResponse(
      {
        ok: false,
        error: 'El valor de la tasa BCV recibido no es un número finito mayor a 0.',
        rawEntry: officialEntry,
      },
      422,
    );
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const recordedAt = new Date().toISOString();
  const { data: inserted, error: insertError } = await supabaseAdmin
    .from('exchange_rates')
    .insert({
      currency: 'USD_BCV',
      rate: validatedRate,
      source: 'dolarapi',
      recorded_at: recordedAt,
    })
    .select('id, currency, rate, source, recorded_at')
    .single();

  if (insertError || !inserted) {
    return jsonResponse(
      {
        ok: false,
        error: insertError?.message ?? 'No se pudo insertar la tasa en exchange_rates.',
      },
      500,
    );
  }

  return jsonResponse(
    {
      ok: true,
      message: 'Tasa USD_BCV sincronizada correctamente.',
      data: inserted,
      providerUpdatedAt: officialEntry.fechaActualizacion ?? null,
    },
    200,
  );
});
