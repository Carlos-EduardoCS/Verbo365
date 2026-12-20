import { cloud, projectUrl, publicKey } from './cloud.ts';

type Credentials = {
  action: 'login' | 'register' | 'recover';
  username: string;
  pin: string;
  recovery?: string;
  newRecovery?: string;
};

export function makeRecoveryCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (n) => n.toString(16).padStart(2, '0'))
    .join('').toUpperCase().match(/.{4}/g)!.join('-');
}

export async function access(credentials: Credentials) {
  if (!cloud) throw new Error('Abra o link do aplicativo para entrar.');
  const response = await fetch(projectUrl + '/functions/v1/reader-access', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: publicKey },
    body: JSON.stringify({ ...credentials, saved: credentials.action !== 'login' }),
    cache: 'no-store',
  }).catch(() => null);
  if (!response) throw new Error('Não foi possível conectar. Confira sua internet e tente novamente.');
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.access_token || !result?.refresh_token) {
    throw new Error(response.status === 404 ? 'O acesso por usuário ainda não foi ativado.'
      : result?.message || 'O serviço de contas está indisponível. Tente novamente.');
  }
  const { error } = await cloud.auth.setSession({
    access_token: result.access_token,
    refresh_token: result.refresh_token,
  });
  if (error) throw new Error('Não foi possível abrir a sessão. Entre novamente.');
}
