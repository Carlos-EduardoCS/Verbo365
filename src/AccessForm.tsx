import { useRef, useState, type FormEvent } from 'react';
import { Check, Copy, Eye, EyeOff, KeyRound } from 'lucide-react';
import { access, makeRecoveryCode } from './access.ts';
import './access.css';

const submitLabels = {
  login: 'Entrar',
  register: 'Criar conta',
  recover: 'Redefinir senha',
};

type Action = keyof typeof submitLabels;

export function AccessForm({ close }: { close: () => void }) {
  const [action, setAction] = useState<Action>('login');
  const [reserve, setReserve] = useState('');
  const [copyState, setCopyState] = useState<'ready' | 'copied' | 'manual'>('ready');
  const [saved, setSaved] = useState(false);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const usernameInput = useRef<HTMLInputElement>(null);
  const login = action === 'login';
  const recover = action === 'recover';

  function switchAction(next: Action) {
    setReserve(next === 'login' ? '' : makeRecoveryCode());
    setAction(next);
    setSaved(false);
    setVisible(false);
    setError('');
    setCopyState('ready');
    usernameInput.current?.focus();
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(reserve);
      setCopyState('copied');
    } catch {
      setCopyState('manual');
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (!login && !saved)) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const username = String(values.get('username')).trim().toLowerCase();
    const pin = String(values.get('pin'));
    const recovery = String(values.get('recovery') ?? '').trim();

    function invalid(name: string, message: string) {
      const field = form.elements.namedItem(name) as HTMLInputElement;
      field.setCustomValidity(message);
      field.reportValidity();
    }

    if (!/^[a-z0-9][a-z0-9._]{1,28}[a-z0-9]$/.test(username)) {
      return invalid('username', 'Use de 3 a 30 caracteres. Comece e termine com letra sem acento ou número.');
    }
    if (recover && !/^[a-f0-9]{32}$/i.test(recovery.replace(/[\s-]/g, ''))) {
      return invalid('recovery', 'Confira os 32 caracteres do código de recuperação anterior.');
    }
    if (!/^\d{8,12}$/.test(pin)) {
      return invalid('pin', 'Use de 8 a 12 números.');
    }
    if (!login) {
      if (/^(\d)\1+$/.test(pin) || '012345678901234567890'.includes(pin) || '987654321098765432109'.includes(pin)) {
        return invalid('pin', 'Escolha uma senha sem sequências simples ou um único número repetido.');
      }
      if (pin !== values.get('confirmation')) {
        return invalid('confirmation', 'As senhas não coincidem. Confira e tente novamente.');
      }
    }
    setError('');
    setVisible(false);
    setBusy(true);
    try {
      await access({
        action, username, pin,
        recovery: recover ? recovery : undefined,
        newRecovery: login ? undefined : reserve,
      });
      form.reset();
      close();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível entrar. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="access-form" onSubmit={submit} aria-busy={busy}
      onInput={(event) => {
        const field = event.target;
        if (field instanceof HTMLInputElement) field.setCustomValidity('');
        setError('');
      }}
    >
      <p className="access-intro" aria-live="polite">
        {login ? 'Entre para sincronizar suas leituras e participar do feed.'
          : recover ? 'Use o código que você guardou para cadastrar uma nova senha.'
            : 'Crie sua conta com um nome de usuário e uma senha numérica.'}
      </p>
      <fieldset disabled={busy}>
        <label>
          Nome de usuário
          <input name="username" ref={usernameInput} required maxLength={30}
            autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            placeholder="Ex. ana.silva" aria-describedby={login ? undefined : 'access-name-help'} />
        </label>
        {!login && (
          <small id="access-name-help">
            Use de 3 a 30 letras sem acento, números, ponto ou sublinhado. Comece e termine com letra ou número.
          </small>
        )}
        {recover && (
          <label>
            Código de recuperação
            <input type="password" name="recovery" autoComplete="off" required
              placeholder="Cole o código anterior" autoCapitalize="none" spellCheck={false} />
          </label>
        )}
        <div key={action} className="access-passwords">
          <div className="access-pin">
            <label>
              {recover ? 'Nova senha numérica' : 'Senha numérica'}
              <input name="pin" type={visible ? 'text' : 'password'} required inputMode="numeric"
                autoComplete={login ? 'current-password' : 'new-password'}
                placeholder="8 a 12 números" />
            </label>
            <button type="button" aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
              onClick={() => setVisible(!visible)}>
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {!login && (
            <label>
              Confirmar senha
              <input name="confirmation" type={visible ? 'text' : 'password'} required
                inputMode="numeric" autoComplete="new-password" />
            </label>
          )}
        </div>
        {login ? (
          <button type="button" className="access-link forgot" onClick={() => switchAction('recover')}>
            Esqueci a senha
          </button>
        ) : (
          <section className="access-reserve">
            <strong><KeyRound size={17} /> {recover ? 'Novo código de recuperação' : 'Código de recuperação'}</strong>
            <p>Guarde em local seguro. Sem ele, você não poderá redefinir a senha.</p>
            <code>{reserve}</code>
            <button type="button" className="secondary-button" onClick={copyCode}>
              {copyState === 'copied' ? <Check size={16} /> : <Copy size={16} />}
              {copyState === 'copied' ? 'Código copiado' : 'Copiar código'}
            </button>
            {copyState === 'manual' && <p role="status">Selecione o código acima e copie manualmente.</p>}
            <label>
              <input type="checkbox" required checked={saved} onChange={(event) => setSaved(event.target.checked)} />
              Guardei o código de recuperação
            </label>
          </section>
        )}
        {error && <p className="access-error" role="alert">{error}</p>}
        <div className="access-actions">
          <button type="button" className="secondary-button" onClick={login ? close : () => switchAction('login')}>
            {login ? 'Cancelar' : 'Voltar'}
          </button>
          <button type="submit" className="primary-button" disabled={busy || (!login && !saved)}>
            {busy ? 'Aguarde…' : submitLabels[action]}
          </button>
        </div>
        {login && (
          <button type="button" className="access-link" onClick={() => switchAction('register')}>
            Criar conta
          </button>
        )}
      </fieldset>
    </form>
  );
}
