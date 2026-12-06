import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const VALID_ROLES = new Set(['admin', 'recepcion', 'fisioterapeuta', 'pasante']);

function buildInitials(fullName: string): string {
  const parts = fullName
    .replace(/^(Dr\.|Dra\.|Lic\.|Br\.)\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'FC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método no permitido' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Faltan variables de entorno de Supabase' }, 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return jsonResponse({ error: 'No autorizado' }, 401);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: callerAuth, error: callerError } = await supabaseAdmin.auth.getUser(token);
  if (callerError || !callerAuth.user) {
    return jsonResponse({ error: 'Sesión inválida o expirada' }, 401);
  }

  const { data: callerProfile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('role, is_active')
    .eq('id', callerAuth.user.id)
    .single();

  if (profileError || !callerProfile || !callerProfile.is_active || callerProfile.role !== 'admin') {
    return jsonResponse({ error: 'Solo administradores activos pueden gestionar usuarios.' }, 403);
  }

  let payload: {
    action?: 'create' | 'update';
    userId?: string;
    fullName?: string;
    email?: string;
    password?: string;
    role?: string;
    specialty?: string;
  };

  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: 'JSON inválido' }, 400);
  }

  const action = payload.action;
  const fullName = (payload.fullName ?? '').trim();
  const email = (payload.email ?? '').trim().toLowerCase();
  const password = (payload.password ?? '').trim();
  const role = (payload.role ?? '').trim();
  const specialty = (payload.specialty ?? '').trim() || null;

  if (!fullName || fullName.length < 3) {
    return jsonResponse({ error: 'El nombre completo debe tener al menos 3 caracteres.' }, 400);
  }
  if (!email || !email.includes('@')) {
    return jsonResponse({ error: 'Correo electrónico inválido.' }, 400);
  }
  if (!VALID_ROLES.has(role)) {
    return jsonResponse({ error: 'Rol inválido.' }, 400);
  }

  const avatarInitials = buildInitials(fullName);

  if (action === 'create') {
    if (password.length < 6) {
      return jsonResponse({ error: 'La contraseña debe tener al menos 6 caracteres.' }, 400);
    }

    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role },
      user_metadata: { full_name: fullName, specialty },
    });

    if (createErr || !created.user) {
      return jsonResponse({ error: createErr?.message ?? 'No se pudo crear el usuario en Auth.' }, 400);
    }

    const { data: profileRow, error: upsertErr } = await supabaseAdmin
      .from('profiles')
      .upsert({
        id: created.user.id,
        full_name: fullName,
        email,
        role,
        specialty,
        avatar_initials: avatarInitials,
        is_active: true,
      })
      .select('id, full_name, email, role, specialty, avatar_initials, is_active, created_at')
      .single();

    if (upsertErr) {
      return jsonResponse({ error: upsertErr.message }, 400);
    }

    return jsonResponse({ user: profileRow }, 201);
  }

  if (action === 'update') {
    const userId = (payload.userId ?? '').trim();
    if (!userId) {
      return jsonResponse({ error: 'userId es requerido.' }, 400);
    }
    if (password && password.length < 6) {
      return jsonResponse({ error: 'La nueva contraseña debe tener al menos 6 caracteres.' }, 400);
    }

    const authUpdate: {
      email?: string;
      password?: string;
      app_metadata: { role: string };
      user_metadata: { full_name: string; specialty: string | null };
    } = {
      email,
      app_metadata: { role },
      user_metadata: { full_name: fullName, specialty },
    };
    if (password) {
      authUpdate.password = password;
    }

    const { error: authUpdErr } = await supabaseAdmin.auth.admin.updateUserById(userId, authUpdate);
    if (authUpdErr) {
      return jsonResponse({ error: authUpdErr.message }, 400);
    }

    const { data: updatedProfile, error: profUpdErr } = await supabaseAdmin
      .from('profiles')
      .update({
        full_name: fullName,
        email,
        role,
        specialty,
        avatar_initials: avatarInitials,
      })
      .eq('id', userId)
      .select('id, full_name, email, role, specialty, avatar_initials, is_active, created_at')
      .single();

    if (profUpdErr) {
      return jsonResponse({ error: profUpdErr.message }, 400);
    }

    return jsonResponse({ user: updatedProfile }, 200);
  }

  return jsonResponse({ error: 'Acción inválida (usa create o update).' }, 400);
});
