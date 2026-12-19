import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BookOpen, CalendarDays, ChevronDown, FileDown, LockKeyhole, Sun } from 'lucide-react';
import { PdfView } from './PdfView.tsx';
import { calendarDayInPlan, makePlan, type Chapter } from './plan.ts';
import { useProgress } from './progress.ts';
import { BooksView, ScheduleView, TodayView, fullDate } from './views.tsx';

const navigation = [
  { id: 'hoje', label: 'Hoje', Icon: Sun },
  { id: 'cronograma', label: 'Cronograma', Icon: CalendarDays },
  { id: 'livros', label: 'Livros', Icon: BookOpen },
  { id: 'pdf', label: 'PDF', Icon: FileDown },
] as const;

type View = (typeof navigation)[number]['id'];
type Confirmation = { title: string; detail: string; label: string; action: () => void };

function currentView(): View {
  return navigation.find(({ id }) => `#${id}` === window.location.hash)?.id ?? 'hoje';
}

function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <span className="brand-mark">
      <BookOpen size={size} strokeWidth={1.65} aria-hidden="true" />
    </span>
  );
}

function Dialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <h2 id="dialog-title">{title}</h2>
      {children}
    </dialog>
  );
}

function chapterAmount(count: number) {
  return `${count} ${count === 1 ? 'capítulo' : 'capítulos'}`;
}

export function App() {
  const localDate = new Date();
  const currentYear = localDate.getFullYear();
  const { year, selectYear, read, unavailable, markChapters } = useProgress(currentYear);
  const inCurrentYear = year === currentYear;
  const [view, setView] = useState(currentView);
  const [month, setMonth] = useState(() => localDate.getMonth());
  const [openDay, setOpenDay] = useState<number>();
  const [jump, setJump] = useState<string>();
  const [yearEditorOpen, setYearEditorOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const [announcement, setAnnouncement] = useState('');
  const plan = useMemo(() => makePlan(year), [year]);
  const planDate = calendarDayInPlan(year, localDate).getTime();
  const day = plan.find(({ date }) => date.getTime() === planDate)!;

  useEffect(() => {
    function onNavigate() {
      setView(currentView());
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', onNavigate);
    return () => window.removeEventListener('hashchange', onNavigate);
  }, []);

  useEffect(() => {
    if (view !== 'cronograma' || !jump) return;
    const target = document.getElementById(jump);
    target?.focus({ preventScroll: true });
    const row = target?.closest('.schedule-day');
    (row ?? target)?.scrollIntoView({ block: 'start' });
    setJump(undefined);
  }, [view, jump]);

  function changePlanYear(nextYear: number) {
    selectYear(nextYear);
    setMonth(localDate.getMonth());
    setOpenDay(undefined);
    setAnnouncement(`Plano de ${nextYear} selecionado.`);
  }

  function goToToday() {
    const currentDate = calendarDayInPlan(currentYear, localDate);
    const currentDay = (inCurrentYear ? plan : makePlan(currentYear)).find(
      ({ date }) => date.getTime() === currentDate.getTime(),
    )!;
    if (!inCurrentYear) changePlanYear(currentYear);
    setMonth(currentDate.getUTCMonth());
    setOpenDay(currentDay.number);
    setJump(`dia-${currentDay.number}`);
  }

  function setChapter(chapter: Chapter, checked: boolean) {
    markChapters([chapter], checked);
  }

  function completeDay(chapters: Chapter[], isToday: boolean) {
    const pending = chapters.filter(({ id }) => !read.has(id));
    if (pending.length === 0) return;
    const action = () => {
      markChapters(pending, true);
      setAnnouncement('Leitura do dia concluída.');
    };
    if (pending.length === 1) {
      action();
      return;
    }
    setConfirmation({
      title: isToday ? 'Concluir leitura de hoje?' : 'Concluir leitura deste dia?',
      detail: `${chapterAmount(pending.length)} serão marcados como lidos.`,
      label: 'Concluir leitura',
      action,
    });
  }

  function changeBook(name: string, chapters: Chapter[], mark: boolean) {
    const affected = chapters.filter(({ id }) => read.has(id) !== mark);
    const isSingle = affected.length === 1;
    const result = mark ? (isSingle ? 'lido' : 'lidos') : isSingle ? 'pendente' : 'pendentes';
    setConfirmation({
      title: mark ? `Concluir ${name}?` : `Reabrir ${name}?`,
      detail: `${chapterAmount(affected.length)} ${isSingle ? 'será marcado' : 'serão marcados'} como ${result}.`,
      label: mark ? 'Concluir livro' : 'Reabrir livro',
      action: () => {
        markChapters(affected, mark);
        setAnnouncement(mark ? `${name} concluído.` : `${name} reaberto.`);
      },
    });
  }

  return (
    <div className="app-shell">
      <div className="startup-intro" aria-hidden="true">
        <div className="startup-brand">
          <BrandMark size={36} />
          <span>Verbo365</span>
        </div>
      </div>
      <a
        className="skip-link"
        href="#conteudo"
        onClick={(event) => {
          event.preventDefault();
          const main = document.getElementById('conteudo');
          main?.focus();
          main?.scrollIntoView();
        }}
      >
        Ir para o conteúdo
      </a>
      <header className="sidebar">
        <a className="brand" href="#hoje" aria-label="Verbo365, ir para Hoje">
          <BrandMark key={view} />
          <span>
            <strong>Verbo365</strong>
            <small>Bíblia em um ano</small>
          </span>
        </a>
        <nav className="navigation" aria-label="Navegação principal">
          {navigation.map(({ id, label, Icon }) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={view === id ? 'page' : undefined}
              onClick={() => {
                if (view === id) window.scrollTo(0, 0);
              }}
            >
              <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
              <span>{label}</span>
            </a>
          ))}
        </nav>
        <div className="storage-note">
          <LockKeyhole size={16} strokeWidth={1.7} aria-hidden="true" />
          <span>
            {unavailable ? (
              'Armazenamento indisponível'
            ) : (
              <>
                Progresso salvo
                <br />
                neste navegador
              </>
            )}
          </span>
        </div>
      </header>

      <main
        key={view}
        id="conteudo"
        className={view === 'hoje' ? 'main-content today-main' : 'main-content'}
        tabIndex={-1}
      >
        <div className="page-header">
          <div className="page-heading">
            <h1>{navigation.find(({ id }) => id === view)!.label}</h1>
            {view === 'hoje' && (
              <time
                className="page-description today-date"
                dateTime={day.date.toISOString().slice(0, 10)}
              >
                {fullDate.format(day.date)}
                {!inCurrentYear && ' · data de referência'}
              </time>
            )}
            {view === 'cronograma' && (
              <p className="page-description">Consulte as leituras do plano de {year}.</p>
            )}
            {view === 'livros' && (
              <p className="page-description">Acompanhe a leitura dos 66 livros da Bíblia.</p>
            )}
          </div>
          <button
            type="button"
            className="year-trigger"
            onClick={() => setYearEditorOpen(true)}
            aria-label={`Ano do plano: ${year}`}
            aria-haspopup="dialog"
          >
            <CalendarDays size={17} strokeWidth={1.7} aria-hidden="true" /> {year}
            <ChevronDown size={15} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        {unavailable && (
          <p className="storage-error" role="alert">
            O navegador não conseguiu salvar o progresso. As alterações desta sessão podem ser
            perdidas ao fechar a página.
          </p>
        )}

        {view === 'hoje' && (
          <TodayView
            plan={plan}
            day={day}
            read={read}
            isToday={inCurrentYear}
            setChapter={setChapter}
            completeDay={() => completeDay(day.chapters, inCurrentYear)}
            resume={(previous, chapter) => {
              setMonth(previous.date.getUTCMonth());
              setOpenDay(previous.number);
              setJump(`retomar-${chapter.id}`);
              window.location.hash = 'cronograma';
            }}
          />
        )}
        {view === 'cronograma' && (
          <ScheduleView
            plan={plan}
            month={month}
            openDay={openDay}
            today={inCurrentYear ? day.number : undefined}
            read={read}
            goToToday={goToToday}
            setMonth={(nextMonth) => {
              setMonth(nextMonth);
              setOpenDay(undefined);
            }}
            setOpenDay={setOpenDay}
            setChapter={setChapter}
            completeDay={(selected) =>
              completeDay(selected.chapters, inCurrentYear && selected.number === day.number)
            }
          />
        )}
        {view === 'livros' && (
          <BooksView read={read} setChapter={setChapter} changeBook={changeBook} />
        )}
        {view === 'pdf' && <PdfView key={year} year={year} plan={plan} />}
      </main>

      <div className="sr-only" role="status">
        {announcement}
      </div>

      {yearEditorOpen && (
        <Dialog title="Ano do plano" close={() => setYearEditorOpen(false)}>
          <p>Cada ano tem seu próprio progresso.</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const value = Number(new FormData(event.currentTarget).get('year'));
              if (!Number.isInteger(value) || value < 1 || value > 9999) return;
              changePlanYear(value);
              setYearEditorOpen(false);
            }}
          >
            <label className="year-field" htmlFor="plan-year">
              Ano
            </label>
            <input
              id="plan-year"
              name="year"
              type="number"
              min="1"
              max="9999"
              step="1"
              defaultValue={year}
              inputMode="numeric"
              required
              autoFocus
            />
            <div className="dialog-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setYearEditorOpen(false)}
              >
                Cancelar
              </button>
              <button className="primary-button" type="submit">
                Usar este ano
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {confirmation && (
        <Dialog title={confirmation.title} close={() => setConfirmation(undefined)}>
          <p>{confirmation.detail}</p>
          <div className="dialog-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => setConfirmation(undefined)}
              autoFocus
            >
              Cancelar
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                confirmation.action();
                setConfirmation(undefined);
              }}
            >
              {confirmation.label}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
