import { useState, type CSSProperties } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers3,
  Minus,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  books,
  chapterReference,
  chapterTotal,
  firstUnreadChapter,
  readCount,
  readingState,
  reference,
  testaments,
  type Chapter,
  type Day,
  type ReadingState,
} from './plan.ts';

const dateFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('pt-BR', { ...options, timeZone: 'UTC' });
export const fullDate = dateFormat({
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const shortDate = dateFormat({ day: 'numeric', month: 'long' });
const shortWeekday = dateFormat({ weekday: 'short' });
const monthFormat = dateFormat({ month: 'long' });
const monthNames = Array.from({ length: 12 }, (_, month) =>
  monthFormat.format(new Date(Date.UTC(2000, month, 1))),
);
const numbers = new Intl.NumberFormat('pt-BR');
const percentages = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
const statusText = { pending: 'Pendente', partial: 'Em andamento', complete: 'Concluído' };

type SetChapter = (chapter: Chapter, checked: boolean) => void;
type ChapterProps = { read: ReadonlySet<number>; setChapter: SetChapter };

function Bubble({ state }: { state: ReadingState }) {
  const complete = state === 'complete';
  const drawDuration = useReducedMotion() ? 0 : 0.3;

  return (
    <span className="bubble" data-state={state} aria-hidden="true">
      {state === 'partial' && <Minus size={15} strokeWidth={2.4} />}
      <svg viewBox="0 0 20 20" width="19" height="19" fill="none">
        {/* Check trace adapted from Spell UI: https://spell.sh/docs/animated-checkbox */}
        <motion.path
          className="reading-checkmark"
          d="M5 10.5 8.182 14 15 6"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: complete ? 1 : 0, opacity: complete ? 1 : 0 }}
          transition={{
            pathLength: { duration: drawDuration, ease: 'easeOut' },
            opacity: { duration: 0, delay: state === 'pending' ? drawDuration : 0 },
          }}
        />
      </svg>
    </span>
  );
}

function CompletionLabel({ children, complete }: { children: string | number; complete: boolean }) {
  const reduceMotion = useReducedMotion();

  return (
    <span className="reading-label">
      {children}
      <motion.span
        className="reading-strike"
        aria-hidden="true"
        initial={false}
        animate={{ scaleX: complete ? 1 : 0, opacity: complete ? 1 : 0 }}
        transition={reduceMotion ? { duration: 0 } : { type: 'spring', duration: 0.4, bounce: 0.2 }}
      />
    </span>
  );
}

function ChapterCheck({
  chapter,
  read,
  setChapter,
  compact,
  id,
}: ChapterProps & { chapter: Chapter; compact?: boolean; id?: string }) {
  const checked = read.has(chapter.id);
  return (
    <label className={compact ? 'chapter-check compact-check' : 'chapter-check'}>
      <input
        id={id}
        className="sr-only"
        type="checkbox"
        checked={checked}
        aria-label={chapterReference(chapter)}
        onChange={(event) => setChapter(chapter, event.currentTarget.checked)}
      />
      <Bubble state={checked ? 'complete' : 'pending'} />
      <CompletionLabel complete={checked}>
        {compact ? chapter.number : chapterReference(chapter)}
      </CompletionLabel>
    </label>
  );
}

function ChapterList({
  day,
  read,
  setChapter,
  focusableIds,
}: ChapterProps & { day: Day; focusableIds?: boolean }) {
  return (
    <ul className="chapter-list">
      {day.chapters.map((chapter) => (
        <li key={chapter.id}>
          <ChapterCheck
            chapter={chapter}
            read={read}
            setChapter={setChapter}
            id={focusableIds ? `retomar-${chapter.id}` : undefined}
          />
        </li>
      ))}
    </ul>
  );
}

function ProgressCard({ read }: { read: ReadonlySet<number> }) {
  const ratio = read.size / chapterTotal;
  const finishedBooks = books.filter(
    (book) => readCount(book.chapters, read) === book.chapters.length,
  ).length;

  return (
    <section className="panel progress-card" aria-labelledby="progress-title">
      <h2 id="progress-title">Seu progresso</h2>
      <div className="progress-content">
        <div className="progress-ring" style={{ '--ratio': `${ratio * 100}%` } as CSSProperties}>
          <div className="progress-ring-label">
            <strong>{percentages.format(ratio)}</strong>
            <span>da Bíblia lida</span>
          </div>
        </div>
        <dl className="progress-metrics">
          <div>
            <dt>
              <Layers3 size={17} strokeWidth={1.6} aria-hidden="true" /> Capítulos lidos
            </dt>
            <dd>
              <strong>{numbers.format(read.size)}</strong> / {numbers.format(chapterTotal)}
            </dd>
          </div>
          <div>
            <dt>
              <BookOpen size={17} strokeWidth={1.6} aria-hidden="true" /> Livros concluídos
            </dt>
            <dd>
              <strong>{finishedBooks}</strong> / {books.length}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

function CompleteButton({
  isToday,
  complete,
  onClick,
}: {
  isToday: boolean;
  complete: boolean;
  onClick: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const animateCompletion = complete && !reduceMotion;

  return (
    <button
      type="button"
      className="primary-button complete-button"
      aria-disabled={complete}
      onClick={() => {
        if (!complete) onClick();
      }}
    >
      <motion.span
        className="complete-button-feedback"
        initial={false}
        animate={
          animateCompletion
            ? { opacity: [0.6, 1], y: [4, 0], scale: [0.97, 1] }
            : { opacity: 1, y: 0, scale: 1 }
        }
        transition={animateCompletion ? { duration: 0.36, ease: 'easeOut' } : { duration: 0 }}
      >
        <Check size={19} strokeWidth={2} aria-hidden="true" />
        {complete
          ? 'Leitura concluída'
          : isToday
            ? 'Concluir leitura de hoje'
            : 'Concluir leitura deste dia'}
      </motion.span>
    </button>
  );
}

export function TodayView({
  plan,
  day,
  read,
  isToday,
  setChapter,
  completeDay,
  resume,
}: ChapterProps & {
  plan: Day[];
  day: Day;
  isToday: boolean;
  completeDay: () => void;
  resume: (day: Day, chapter: Chapter) => void;
}) {
  const checked = readCount(day.chapters, read);
  const next = firstUnreadChapter(plan, read);
  const hasEarlierReading = next && next.day.number < day.number;

  return (
    <div className="today-grid">
      <section className="reading-hero" aria-labelledby="reading-reference">
        <div className="hero-copy">
          <p className="hero-label">
            <BookOpen size={17} strokeWidth={1.7} aria-hidden="true" /> Leitura do dia
          </p>
          <h2 id="reading-reference">{reference(day.chapters)}</h2>
          <p className="hero-position">
            Dia {day.number} de {plan.length} <span aria-hidden="true">·</span>{' '}
            {day.chapters.length} capítulos
          </p>
        </div>
      </section>

      <ProgressCard read={read} />

      <section className="panel resume-card" aria-labelledby="resume-title">
        <span className="resume-icon">
          <Bookmark size={19} strokeWidth={1.6} aria-hidden="true" />
        </span>
        <div className="resume-copy">
          <h2 id="resume-title">Onde parei?</h2>
          {next ? (
            <>
              <p className="resume-reference">{chapterReference(next.chapter)}</p>
              <p className="resume-meta">
                {hasEarlierReading ? 'Primeiro pendente' : 'Próximo capítulo'} ·{' '}
                {shortDate.format(next.day.date)}
              </p>
              <button
                type="button"
                className="text-button resume-link"
                onClick={() => resume(next.day, next.chapter)}
              >
                {hasEarlierReading ? 'Retomar de onde parei' : 'Continuar em ordem'}{' '}
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            </>
          ) : (
            <p className="resume-meta">Você concluiu a leitura da Bíblia neste ano.</p>
          )}
        </div>
      </section>

      <section className="panel chapters-card" aria-labelledby="chapters-title">
        <div className="panel-heading">
          <h2 id="chapters-title">{isToday ? 'Capítulos de hoje' : 'Capítulos do dia'}</h2>
          <span className="count-label">
            {checked} de {day.chapters.length} lidos
          </span>
        </div>
        <ChapterList day={day} read={read} setChapter={setChapter} />
        <div className="today-action">
          <CompleteButton
            isToday={isToday}
            complete={checked === day.chapters.length}
            onClick={completeDay}
          />
        </div>
      </section>
    </div>
  );
}

export function ScheduleView({
  plan,
  month,
  openDay,
  today,
  read,
  setChapter,
  goToToday,
  setMonth,
  setOpenDay,
  completeDay,
}: ChapterProps & {
  plan: Day[];
  month: number;
  openDay?: number;
  today?: number;
  goToToday: () => void;
  setMonth: (month: number) => void;
  setOpenDay: (day?: number) => void;
  completeDay: (day: Day) => void;
}) {
  const monthDays = plan.filter(({ date }) => date.getUTCMonth() === month);

  return (
    <section className="panel schedule-panel" aria-label={`Leituras de ${monthNames[month]}`}>
      <div className="schedule-tools">
        <div className="month-picker">
          <button
            type="button"
            className="icon-button"
            aria-label="Mês anterior"
            disabled={month === 0}
            onClick={() => setMonth(month - 1)}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <div className="select-frame">
            <select
              aria-label="Mês do cronograma"
              value={month}
              onChange={(event) => setMonth(Number(event.target.value))}
            >
              {monthNames.map((name, index) => (
                <option key={name} value={index}>
                  {name[0].toUpperCase() + name.slice(1)}
                </option>
              ))}
            </select>
            <ChevronDown size={16} aria-hidden="true" />
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Próximo mês"
            disabled={month === 11}
            onClick={() => setMonth(month + 1)}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
        <button type="button" className="text-button go-today" onClick={goToToday}>
          <CalendarDays size={17} strokeWidth={1.7} aria-hidden="true" /> Voltar para hoje
        </button>
      </div>

      <ul className="schedule-list">
        {monthDays.map((day) => {
          const checked = readCount(day.chapters, read);
          const status = readingState(checked, day.chapters.length);
          const open = day.number === openDay;
          const isToday = day.number === today;
          return (
            <li key={day.number} className="schedule-day" data-today={isToday || undefined}>
              <button
                type="button"
                className="day-toggle"
                id={`dia-${day.number}`}
                aria-expanded={open}
                aria-controls={`leitura-${day.number}`}
                onClick={() => setOpenDay(open ? undefined : day.number)}
              >
                <time className="day-date" dateTime={day.date.toISOString().slice(0, 10)}>
                  <strong>{day.date.getUTCDate()}</strong>
                  <span>{shortWeekday.format(day.date).replace('.', '')}</span>
                </time>
                <span className="day-reference">
                  {reference(day.chapters)}
                  {isToday && <span className="today-label">Hoje</span>}
                </span>
                <span className="day-status">
                  <Bubble state={status} />
                  <span>{statusText[status]}</span>
                </span>
                <ChevronDown className="disclosure-arrow" size={17} aria-hidden="true" />
              </button>
              <div id={`leitura-${day.number}`} className="day-detail" hidden={!open}>
                {open && (
                  <>
                    <ChapterList day={day} read={read} setChapter={setChapter} focusableIds />
                    <CompleteButton
                      isToday={isToday}
                      complete={status === 'complete'}
                      onClick={() => completeDay(day)}
                    />
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function BooksView({
  read,
  setChapter,
  changeBook,
}: ChapterProps & {
  changeBook: (name: string, chapters: Chapter[], mark: boolean) => void;
}) {
  const [openBook, setOpenBook] = useState<string>();

  return (
    <div className="testaments">
      {testaments.map((testament, index) => (
        <section
          className="panel testament"
          key={testament.name}
          aria-labelledby={`testamento-${index}`}
        >
          <div className="panel-heading">
            <h2 id={`testamento-${index}`}>{testament.name}</h2>
            <span className="count-label">{testament.books.length} livros</span>
          </div>
          <ul className="book-list">
            {testament.books.map((book) => {
              const id = book.chapters[0].id;
              const checked = readCount(book.chapters, read);
              const total = book.chapters.length;
              const status = readingState(checked, total);
              const complete = status === 'complete';
              const open = openBook === book.name;
              return (
                <li key={book.name} className="book-entry">
                  <div className="book-row">
                    <button
                      type="button"
                      className="book-check"
                      role="checkbox"
                      aria-checked={status === 'partial' ? 'mixed' : complete}
                      aria-label={`Leitura de ${book.name}`}
                      aria-describedby={`contagem-${id}`}
                      aria-haspopup="dialog"
                      onClick={() => changeBook(book.name, book.chapters, !complete)}
                    >
                      <Bubble state={status} />
                    </button>
                    <button
                      type="button"
                      className="book-toggle"
                      aria-expanded={open}
                      aria-controls={`livro-${id}`}
                      onClick={() => setOpenBook(open ? undefined : book.name)}
                    >
                      <span>
                        <strong>
                          <CompletionLabel complete={complete}>{book.name}</CompletionLabel>
                        </strong>
                        <span id={`contagem-${id}`} className="book-count">
                          {checked} de {total} {total === 1 ? 'capítulo' : 'capítulos'}
                        </span>
                      </span>
                      <ChevronDown className="disclosure-arrow" size={17} aria-hidden="true" />
                    </button>
                  </div>
                  <div id={`livro-${id}`} className="book-detail" hidden={!open}>
                    {open && (
                      <ul className="book-chapters" aria-label={`Capítulos de ${book.name}`}>
                        {book.chapters.map((chapter) => (
                          <li key={chapter.id}>
                            <ChapterCheck
                              compact
                              chapter={chapter}
                              read={read}
                              setChapter={setChapter}
                            />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
