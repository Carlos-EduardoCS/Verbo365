import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  books,
  calendarDayInPlan,
  chapterReference,
  chapterTotal,
  firstUnreadChapter,
  makePlan,
  readCount,
  readingState,
  reference,
  testaments,
} from '../src/plan.ts';

test('o cânon tem 66 livros, 1.189 capítulos e dois testamentos em ordem', () => {
  assert.equal(books.length, 66);
  assert.equal(chapterTotal, 1189);
  assert.deepEqual(
    testaments.map(({ books }) => books.length),
    [39, 27],
  );
  assert.equal(testaments[0].books.at(-1)?.name, 'Malaquias');
  assert.equal(testaments[1].books[0].name, 'Mateus');
});

for (const { year, days, groupsOfThree, groupsOfFour } of [
  { year: 2026, days: 365, groupsOfThree: 271, groupsOfFour: 94 },
  { year: 2028, days: 366, groupsOfThree: 275, groupsOfFour: 91 },
]) {
  test(`plano de ${year} cobre o cânon inteiro exatamente uma vez`, () => {
    const plan = makePlan(year);
    const chapters = plan.flatMap((day) => day.chapters);
    assert.equal(plan.length, days);
    assert.equal(plan[0].date.toISOString().slice(0, 10), `${year}-01-01`);
    assert.equal(plan.at(-1)?.date.toISOString().slice(0, 10), `${year}-12-31`);
    assert.equal(
      plan.some(({ date }) => date.getUTCMonth() === 1 && date.getUTCDate() === 29),
      days === 366,
    );
    assert.equal(chapterReference(chapters[0]), 'Gênesis 1');
    assert.equal(chapterReference(chapters.at(-1)!), 'Apocalipse 22');
    assert.deepEqual(
      chapters.map(({ id }) => id),
      Array.from({ length: 1189 }, (_, index) => index + 1),
    );
    assert.equal(plan.filter(({ chapters }) => chapters.length === 3).length, groupsOfThree);
    assert.equal(plan.filter(({ chapters }) => chapters.length === 4).length, groupsOfFour);

    for (const day of plan) {
      assert.equal(day.chapters[0].id, Math.floor(((day.number - 1) * 1189) / days) + 1);
      assert.equal(day.chapters.at(-1)?.id, Math.floor((day.number * 1189) / days));
    }
  });
}

test('fevereiro respeita o calendário gregoriano e a data de referência de outro ano', () => {
  assert.equal(makePlan(1900).length, 365);
  assert.equal(makePlan(2000).length, 366);
  assert.equal(makePlan(1)[0].date.toISOString().slice(0, 10), '0001-01-01');
  assert.equal(
    calendarDayInPlan(2026, new Date(2028, 1, 29))
      .toISOString()
      .slice(0, 10),
    '2026-02-28',
  );
});

test('um dia que cruza livros exige capítulos de ambos para ficar concluído', () => {
  const day = makePlan(2026)[15];
  assert.equal(reference(day.chapters), 'Gênesis 49–50 e Êxodo 1–2');
  assert.equal(reference(day.chapters.slice(0, 3)), 'Gênesis 49–50 e Êxodo 1');
  const read = new Set([49, 50]);
  assert.equal(readingState(readCount(day.chapters, read), day.chapters.length), 'partial');
  read.add(51).add(52);
  assert.equal(readingState(readCount(day.chapters, read), day.chapters.length), 'complete');
});

test('a retomada localiza o primeiro capítulo não lido na ordem bíblica', () => {
  const plan = makePlan(2026);
  assert.equal(chapterReference(firstUnreadChapter(plan, new Set())!.chapter), 'Gênesis 1');
  const resume = firstUnreadChapter(plan, new Set([1, 3, 4, 49]));
  assert.equal(resume?.day.number, 1);
  assert.equal(chapterReference(resume!.chapter), 'Gênesis 2');
  const read = new Set(plan.slice(0, 16).flatMap((day) => day.chapters.map(({ id }) => id)));
  const next = firstUnreadChapter(plan, read)!;
  assert.equal(next.day.number, 17);
  assert.equal(chapterReference(next.chapter), 'Êxodo 3');
  assert.equal(
    firstUnreadChapter(plan, new Set(plan.flatMap((day) => day.chapters.map(({ id }) => id)))),
    undefined,
  );
});
