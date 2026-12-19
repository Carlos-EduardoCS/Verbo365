const canon = [
  ['Gênesis', 50],
  ['Êxodo', 40],
  ['Levítico', 27],
  ['Números', 36],
  ['Deuteronômio', 34],
  ['Josué', 24],
  ['Juízes', 21],
  ['Rute', 4],
  ['1 Samuel', 31],
  ['2 Samuel', 24],
  ['1 Reis', 22],
  ['2 Reis', 25],
  ['1 Crônicas', 29],
  ['2 Crônicas', 36],
  ['Esdras', 10],
  ['Neemias', 13],
  ['Ester', 10],
  ['Jó', 42],
  ['Salmos', 150],
  ['Provérbios', 31],
  ['Eclesiastes', 12],
  ['Cânticos', 8],
  ['Isaías', 66],
  ['Jeremias', 52],
  ['Lamentações', 5],
  ['Ezequiel', 48],
  ['Daniel', 12],
  ['Oseias', 14],
  ['Joel', 3],
  ['Amós', 9],
  ['Obadias', 1],
  ['Jonas', 4],
  ['Miqueias', 7],
  ['Naum', 3],
  ['Habacuque', 3],
  ['Sofonias', 3],
  ['Ageu', 2],
  ['Zacarias', 14],
  ['Malaquias', 4],
  ['Mateus', 28],
  ['Marcos', 16],
  ['Lucas', 24],
  ['João', 21],
  ['Atos', 28],
  ['Romanos', 16],
  ['1 Coríntios', 16],
  ['2 Coríntios', 13],
  ['Gálatas', 6],
  ['Efésios', 6],
  ['Filipenses', 4],
  ['Colossenses', 4],
  ['1 Tessalonicenses', 5],
  ['2 Tessalonicenses', 3],
  ['1 Timóteo', 6],
  ['2 Timóteo', 4],
  ['Tito', 3],
  ['Filemom', 1],
  ['Hebreus', 13],
  ['Tiago', 5],
  ['1 Pedro', 5],
  ['2 Pedro', 3],
  ['1 João', 5],
  ['2 João', 1],
  ['3 João', 1],
  ['Judas', 1],
  ['Apocalipse', 22],
] as const;

export type Chapter = { id: number; book: string; number: number };
export type Book = { name: string; chapters: Chapter[] };
export type Day = { number: number; date: Date; chapters: Chapter[] };
export type ReadingState = 'pending' | 'partial' | 'complete';

let nextChapterId = 1;
export const books: Book[] = canon.map(([name, count]) => ({
  name,
  chapters: Array.from({ length: count }, (_, i) => ({
    id: nextChapterId++,
    book: name,
    number: i + 1,
  })),
}));

const newTestamentStart = books.findIndex((book) => book.name === 'Mateus');
export const testaments = [
  { name: 'Antigo Testamento', books: books.slice(0, newTestamentStart) },
  { name: 'Novo Testamento', books: books.slice(newTestamentStart) },
];

const chapters = books.flatMap((book) => book.chapters);
export const chapterTotal = chapters.length;
const dayInMilliseconds = 86_400_000;

function calendarDate(year: number, month: number, day: number) {
  const date = new Date(0);
  date.setUTCFullYear(year, month, day);
  return date;
}

export function calendarDayInPlan(year: number, localDate: Date) {
  const month = localDate.getMonth();
  const monthLength = calendarDate(year, month + 1, 0).getUTCDate();
  return calendarDate(year, month, Math.min(localDate.getDate(), monthLength));
}

export function makePlan(year: number): Day[] {
  const firstDay = calendarDate(year, 0, 1).getTime();
  const days = (calendarDate(year + 1, 0, 1).getTime() - firstDay) / dayInMilliseconds;
  return Array.from({ length: days }, (_, index) => ({
    number: index + 1,
    date: new Date(firstDay + index * dayInMilliseconds),
    chapters: chapters.slice(
      Math.floor((index * chapterTotal) / days),
      Math.floor(((index + 1) * chapterTotal) / days),
    ),
  }));
}

export function chapterReference(chapter: Chapter) {
  return `${chapter.book} ${chapter.number}`;
}

export function reference(chapters: readonly Chapter[]) {
  const ranges: { book: string; first: number; last: number }[] = [];

  for (const chapter of chapters) {
    const range = ranges.at(-1);
    if (range?.book === chapter.book && range.last + 1 === chapter.number) {
      range.last = chapter.number;
    } else {
      ranges.push({ book: chapter.book, first: chapter.number, last: chapter.number });
    }
  }

  const names = ranges.map(
    ({ book, first, last }) => `${book} ${first}${first === last ? '' : `–${last}`}`,
  );
  return new Intl.ListFormat('pt-BR').format(names);
}

export function readCount(chapters: readonly Chapter[], read: ReadonlySet<number>) {
  return chapters.reduce((count, chapter) => count + Number(read.has(chapter.id)), 0);
}

export function readingState(count: number, total: number): ReadingState {
  if (count === 0) return 'pending';
  return count === total ? 'complete' : 'partial';
}

export function firstUnreadChapter(plan: readonly Day[], read: ReadonlySet<number>) {
  for (const day of plan) {
    const chapter = day.chapters.find(({ id }) => !read.has(id));
    if (chapter) return { day, chapter };
  }
}
