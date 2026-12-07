// ERREJOTA: cria o login de um barbeiro. Só o administrador pode chamar.
// Deploy: supabase functions deploy criar-barbeiro
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // 1) Quem está chamando? Precisa ser admin.
    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: { user }, error: userErr } = await userClient.auth.getUser();
    if (userErr || !user || user.app_metadata?.role !== 'admin') {
      return json({ error: 'Apenas o administrador pode criar acessos.' }, 403);
    }

    // 2) Dados recebidos
    const { email, password, barber_id } = await req.json();
    if (!email || !password || String(password).length < 6 || !barber_id) {
      return json({ error: 'Dados inválidos.' }, 400);
    }

    // 3) Confere se o barbeiro existe
    const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: barber } = await admin.from('barbers').select('id').eq('id', barber_id).maybeSingle();
    if (!barber) return json({ error: 'Barbeiro não encontrado.' }, 404);

    // 4) Cria o usuário já com o papel "barbeiro" e o vínculo com o barbeiro
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: 'barbeiro', barber_id },
    });
    if (error) return json({ error: error.message }, 400);

    return json({ ok: true, user_id: data.user.id });
  } catch (e) {
    return json({ error: 'Erro interno: ' + String(e) }, 500);
  }
});
