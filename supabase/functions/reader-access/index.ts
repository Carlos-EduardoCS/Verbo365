import { createClient } from 'npm:@supabase/supabase-js@2.120.1';

const url = Deno.env.get('SUPABASE_URL')!;
const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
const admin = createClient(url, service, { auth });
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};

function reply(status: number, message: string) {
  return Response.json({ message }, { status, headers });
}

async function digest(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function allow(key: string, max: number) {
  const { data } = await admin.rpc('allow_access', {
    bucket_name: await digest(key),
    max_attempts: max,
  }).throwOnError();
  return data === true;
}

const recoveryCode = (value: unknown) =>
  typeof value === 'string' ? value.toLowerCase().replace(/[\s-]/g, '') : '';

const duplicate = () => reply(409, 'Esse nome de usuário já está em uso. Escolha outro.');
const invalid = () => reply(401, 'Nome de usuário ou senha incorretos.');
const limited = () => reply(429, 'Muitas tentativas. Aguarde 10 minutos antes de tentar de novo.');
const unavailable = () => reply(503, 'Serviço indisponível no momento. Tente novamente em instantes.');

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, 'Método não permitido.');
  if (!request.headers.get('content-type')?.includes('application/json')) return reply(415, 'Envie JSON.');
  const size = Number(request.headers.get('content-length'));
  if (!size || size > 2048) return reply(400, 'Confira os dados enviados.');

  try {
    const input = await request.json().catch(() => null);
    const action = input?.action;
    const username = typeof input?.username === 'string' ? input.username.trim().toLowerCase() : '';
    const pin = input?.pin;
    if (!['register', 'login', 'recover'].includes(action) ||
        !/^[a-z0-9][a-z0-9._]{1,28}[a-z0-9]$/.test(username) ||
        typeof pin !== 'string' || !/^\d{8,12}$/.test(pin)) {
      return reply(400, 'Confira o nome de usuário e a senha numérica.');
    }
    const oldCode = recoveryCode(input.recovery);
    const newCode = recoveryCode(input.newRecovery);
    if (action !== 'login') {
      if (/^(\d)\1+$/.test(pin) || '012345678901234567890'.includes(pin) ||
          '987654321098765432109'.includes(pin)) return reply(400, 'Escolha uma senha menos previsível.');
      if (input.saved !== true || !/^[0-9a-f]{32}$/.test(newCode) || newCode === oldCode) {
        return reply(400, 'Guarde e confirme o novo código de recuperação.');
      }
    }

    const ip = request.headers.get('cf-connecting-ip') ||
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
    if (!await allow('ip:' + action + ':' + ip, action === 'register' ? 20 : 60)) return limited();
    if (!await allow('account:' + action + ':' + username, action === 'recover' ? 5 : 10)) return limited();

    const accounts = admin.from('reader_accounts');
    const { data: account } = await accounts.select('user_id,salt').eq('username', username)
      .maybeSingle().throwOnError();
    if (action === 'register' && account) return duplicate();
    if (action === 'login' && !account) return invalid();

    // A senha efetiva do Auth inclui um segredo aleatório mantido apenas no servidor.
    const salt = account?.salt ?? crypto.randomUUID().replaceAll('-', '');
    const email = (await digest(salt)).slice(0, 32) + '@accounts.verbo365.invalid';
    const password = 'Vb!' + salt + ':' + pin;
    if (action === 'register') {
      const { data, error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true, app_metadata: { username },
      });
      if (error) return unavailable();
      const { error: insertError } = await accounts.insert({
        username, user_id: data.user.id, salt, recovery_hash: await digest(newCode),
      });
      if (insertError) {
        await admin.auth.admin.deleteUser(data.user.id);
        return insertError.code === '23505' ? duplicate() : unavailable();
      }
    }

    if (action === 'recover') {
      const invalidCode = () => reply(401, 'Nome de usuário ou código de recuperação incorreto.');
      if (!account || !/^[0-9a-f]{32}$/.test(oldCode)) return invalidCode();
      const lock = crypto.randomUUID();
      const stale = new Date(Date.now() - 120000).toISOString();
      const { data: reserved } = await accounts.update({
        recovery_lock: lock, locked_at: new Date().toISOString(),
      }).eq('user_id', account.user_id).eq('recovery_hash', await digest(oldCode))
        .or('recovery_lock.is.null,locked_at.lt.' + stale).select('user_id')
        .maybeSingle().throwOnError();
      if (!reserved) return invalidCode();
      const { error } = await admin.auth.admin.updateUserById(account.user_id, { password });
      if (error) {
        await accounts.update({ recovery_lock: null, locked_at: null }).eq('recovery_lock', lock);
        return reply(400, 'Não foi possível alterar a senha. Escolha uma senha diferente.');
      }
      await admin.rpc('finish_recovery', {
        account_id: account.user_id, lock_id: lock, new_hash: await digest(newCode),
      }).throwOnError();
    }

    const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { auth });
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      if (error?.status === 429) return limited();
      return action === 'login' ? invalid() : reply(503, 'Dados salvos. Entre com sua senha para continuar.');
    }
    const { access_token, refresh_token } = data.session;
    return Response.json({ access_token, refresh_token }, { headers });
  } catch {
    return unavailable();
  }
});
