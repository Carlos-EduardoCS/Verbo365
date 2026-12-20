import { createClient, type User } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

// Chave pública do navegador. As permissões de cada leitor são aplicadas pelo banco.
export const projectUrl = 'https://gziuxgxtaxwrvfyprjlb.supabase.co';
export const publicKey = 'sb_publishable_uTM7IkBwjgsmGBD36a0VPQ_1RJPIFVy';
export const cloud = location.protocol === 'file:' ? null : createClient(
  projectUrl,
  publicKey,
  { auth: { flowType: 'pkce' } },
);

export function useReader() {
  const [reader, setReader] = useState<User | null>(null);
  useEffect(() => {
    if (!cloud) return;
    const { data } = cloud.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      setReader(user?.app_metadata?.username ? user : null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return reader;
}
