import { useEffect, useState } from 'react';
import { BookOpen, Download, RefreshCw, Send, Trash2 } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { cloud, projectUrl, publicKey } from './cloud.ts';
import { clearSyncedCache } from './progress.ts';
import { ConfirmationDialog, type Confirmation } from './Dialog.tsx';
import './community.css';

type Prompt = Event & { prompt: () => Promise<void> };

export function Install({ open }: { open: () => void }) {
  const [prompt, setPrompt] = useState<Prompt>();
  const [installed, setInstalled] = useState(matchMedia('(display-mode: standalone)').matches);
  useEffect(() => {
    function ready(event: Event) {
      event.preventDefault();
      setPrompt(event as Prompt);
    }
    const done = () => setInstalled(true);
    window.addEventListener('beforeinstallprompt', ready);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('beforeinstallprompt', ready);
      window.removeEventListener('appinstalled', done);
    };
  }, []);
  if (installed || !cloud) return null;
  return (
    <button className="secondary-button install" aria-label="Instalar aplicativo" onClick={() => {
      if (!prompt) return open();
      void prompt.prompt().catch(open);
      setPrompt(undefined);
    }}>
      <Download size={18} /> <span>Instalar</span>
    </button>
  );
}

type AccountProps = { reader: User | null; close: () => void; sync: string };

export function Account({ reader, close, sync }: AccountProps) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);

  async function connect() {
    if (!cloud) return;
    setBusy(true);
    try {
      if (reader) {
        const { error } = await cloud.auth.signOut({ scope: 'local' });
        if (error) throw error;
        clearSyncedCache(reader.id);
        close();
        return;
      }
      const result = await fetch(projectUrl + '/auth/v1/settings', {
        headers: { apikey: publicKey },
      });
      if (!result.ok) throw new Error();
      if (!(await result.json()).external?.google) {
        setError('O login com Google ainda não está ativo. Você já pode ler e salvar neste aparelho.');
        return;
      }
      const { error } = await cloud.auth.signInWithOAuth({
        provider: 'google', options: { redirectTo: location.origin + '/' },
      });
      if (error) throw error;
    } catch {
      setError('Não foi possível conectar. Verifique sua internet e tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p>{reader
        ? <>Conectado como <strong>{reader.email}</strong>. Seu progresso é privado. {sync === 'saved' ? 'Leituras sincronizadas.' : 'Há uma sincronização pendente.'}</>
        : cloud
          ? 'Use sua conta Google para guardar o progresso de cada ano e participar do feed. Só você vê suas marcações.'
          : 'Para entrar e participar do feed, abra o link do aplicativo pela internet.'}</p>
      {error && <p role="alert">{error}</p>}
      <div className="dialog-actions">
        <button className="secondary-button" onClick={close}>{reader ? 'Fechar' : 'Agora não'}</button>
        {cloud && (
          <button
            className="primary-button"
            disabled={busy}
            onClick={() => {
              if (reader && sync !== 'saved') setConfirmExit(true);
              else void connect();
            }}
          >
            {reader ? 'Sair' : 'Entrar com Google'}
          </button>
        )}
      </div>
      <ConfirmationDialog
        confirmation={confirmExit ? {
          title: 'Sair da conta?',
          detail: 'Há leituras pendentes de sincronização. Deseja sair mesmo assim?',
          label: 'Sair mesmo assim',
          action: connect,
        } : undefined}
        close={() => setConfirmExit(false)}
      />
    </>
  );
}

type Post = {
  id: string;
  author: string;
  owner_id: string;
  passage: string;
  body: string;
  created_at: string;
};

const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' });

export function Feed({ reader, passage, login }: {
  reader: User | null;
  passage: string;
  login: () => void;
}) {
  if (!reader) return (
    <section className="community-panel welcome">
      <BookOpen size={34} />
      <h2>O que a leitura de hoje despertou em você?</h2>
      <p>Entre para compartilhar uma reflexão sobre {passage} e conhecer as experiências de outros leitores.</p>
      <button className="primary-button" onClick={login}>Entrar para participar</button>
    </section>
  );
  return <Reflections reader={reader} passage={passage} />;
}

function Reflections({ reader, passage }: { reader: User; passage: string }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [limit, setLimit] = useState(20);
  const [refresh, setRefresh] = useState(0);
  const [message, setMessage] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const reload = () => setRefresh((value) => value + 1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void cloud!.from('reflections').select('id,author,owner_id,passage,body,created_at').order('created_at', { ascending: false })
      .order('id', { ascending: false }).limit(limit + 1).then(({ data, error }) => {
        if (!active) return;
        setLoading(false);
        setLoadError(Boolean(error));
        if (data) setPosts(data);
      });
    return () => { active = false; };
  }, [limit, refresh]);

  async function share(form: HTMLFormElement) {
    const data = new FormData(form);
    const author = String(data.get('author')).trim();
    const book = String(data.get('passage')).trim();
    if (!book || author.length < 2 || author.includes('@') || !body.trim()) {
      setMessage('Preencha a referência, a reflexão e seu nome público sem usar e-mail.');
      return;
    }
    setBusy(true);
    const { error } = await cloud!.from('reflections').insert({
      owner_id: reader.id, author, passage: book, body: body.trim(),
    });
    setBusy(false);
    if (error) return setMessage('Não foi possível publicar. Confira sua conexão e tente novamente.');
    setBody('');
    setMessage('Reflexão publicada.');
    reload();
  }

  async function remove(id: string) {
    setBusy(true);
    const { error } = await cloud!.from('reflections').delete().eq('id', id).eq('owner_id', reader.id);
    setBusy(false);
    setMessage(error ? 'Não foi possível excluir a reflexão.' : 'Reflexão excluída.');
    reload();
  }

  return (
    <div className="feed-layout">
      <form className="community-panel composer" onSubmit={(event) => {
        event.preventDefault();
        void share(event.currentTarget);
      }}>
        <h2>Compartilhe sua leitura</h2>
        <label>Nome público<input name="author" minLength={2} maxLength={40} required placeholder="Nome ou apelido" /></label>
        <label>Referência bíblica<input name="passage" required maxLength={120} defaultValue={passage} /></label>
        <label>Sua reflexão
          <textarea rows={4} value={body} required maxLength={1200} disabled={busy}
            placeholder="O que você aprendeu com essa passagem?"
            onChange={(event) => setBody(event.target.value)} />
        </label>
        <small>Visível para todas as contas confirmadas. Seu e-mail e seu progresso ficam privados.</small>
        <button className="primary-button" disabled={busy || !body.trim()}><Send size={16} /> Publicar</button>
        <span role="status">{message}</span>
      </form>
      <section className="feed-list" aria-label="Reflexões da comunidade">
        <div className="feed-heading">
          <h2>Na comunidade</h2>
          <button className="icon-button" disabled={loading} aria-label="Atualizar feed" onClick={reload}><RefreshCw size={17} /></button>
        </div>
        {loading && <p role="status">Buscando reflexões…</p>}
        {loadError && <p role="alert">Não foi possível carregar o feed. Tente atualizar.</p>}
        {!loading && !loadError && !posts.length && <p>Seja a primeira pessoa a compartilhar uma reflexão.</p>}
        {posts.slice(0, limit).map((post) => (
          <article key={post.id} className="community-panel">
            <div className="feed-heading">
              <div><strong>{post.author}</strong><time dateTime={post.created_at}>{date.format(new Date(post.created_at))}</time></div>
              {reader.id === post.owner_id && (
                <button
                  className="icon-button"
                  aria-label="Excluir reflexão"
                  disabled={busy}
                  onClick={() => setConfirmation({
                    title: 'Excluir esta reflexão?',
                    detail: 'A publicação será removida do feed. Essa ação não pode ser desfeita.',
                    label: 'Excluir',
                    action: () => remove(post.id),
                  })}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
            <h3>{post.passage}</h3>
            <p>{post.body}</p>
          </article>
        ))}
        {posts.length > limit && <button className="secondary-button" onClick={() => setLimit(limit + 20)}>Ver mais</button>}
      </section>
      <ConfirmationDialog confirmation={confirmation} close={() => setConfirmation(undefined)} />
    </div>
  );
}
