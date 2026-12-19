import { PageSizes, PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont } from 'pdf-lib';
import { reference, type Day } from './plan.ts';

const [pageWidth] = PageSizes.A4;
const margin = 44;
const tableRight = pageWidth - margin;
const tableWidth = tableRight - margin;
const dateX = margin + 12;
const weekdayX = margin + 92;
const referenceX = margin + 200;
const checkboxX = tableRight - 36;
const rowHeight = 18.75;
const tableTop = 702;
const tableHeaderHeight = 25;

const green = rgb(0.098, 0.235, 0.192);
const ink = rgb(0.125, 0.173, 0.157);
const muted = rgb(0.31, 0.37, 0.34);
const line = rgb(0.83, 0.87, 0.85);
const tint = rgb(0.918, 0.953, 0.931);
const alternateRow = rgb(0.968, 0.979, 0.972);

const monthFormat = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });
const weekdayFormat = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' });

function capitalize(text: string) {
  return text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1);
}

function drawHeader(
  page: PDFPage,
  month: number,
  year: number,
  days: number,
  font: PDFFont,
  bold: PDFFont,
) {
  const brand = 'Verbo365';
  page.drawText(brand, { x: margin, y: 791, font: bold, size: 16, color: green });
  page.drawText('PLANO ANUAL DE LEITURA BÍBLICA', {
    x: margin + bold.widthOfTextAtSize(brand, 16) + 16,
    y: 793,
    font: bold,
    size: 8,
    color: muted,
  });

  const yearText = String(year);
  const badgeWidth = 48;
  const badgeX = tableRight - badgeWidth;
  page.drawRectangle({ x: badgeX, y: 783, width: badgeWidth, height: 24, color: tint });
  page.drawText(yearText, {
    x: badgeX + (badgeWidth - bold.widthOfTextAtSize(yearText, 11)) / 2,
    y: 791,
    font: bold,
    size: 11,
    color: green,
  });

  const monthName = capitalize(monthFormat.format(new Date(Date.UTC(2024, month, 1))));
  page.drawText(monthName, { x: margin, y: 737, font: bold, size: 35, color: green });

  const readingCount = `${days} leituras diárias`;
  const countWidth = font.widthOfTextAtSize(readingCount, 10);
  page.drawText(readingCount, {
    x: tableRight - countWidth,
    y: 740,
    font,
    size: 10,
    color: muted,
  });
}

function drawReadings(page: PDFPage, days: readonly Day[], font: PDFFont, bold: PDFFont) {
  const headerBottom = tableTop - tableHeaderHeight;
  page.drawRectangle({
    x: margin,
    y: headerBottom,
    width: tableWidth,
    height: tableHeaderHeight,
    color: tint,
  });

  const columns = [
    { label: 'Data', x: dateX },
    { label: 'Dia da semana', x: weekdayX },
    { label: 'Leitura', x: referenceX },
    { label: 'Lido', x: checkboxX - (bold.widthOfTextAtSize('Lido', 9) - 9) / 2 },
  ];
  for (const { label, x } of columns) {
    page.drawText(label, { x, y: headerBottom + 9, font: bold, size: 9, color: green });
  }

  for (const [index, day] of days.entries()) {
    const rowBottom = headerBottom - (index + 1) * rowHeight;
    const baseline = rowBottom + 5.6;

    if (index % 2 === 0) {
      page.drawRectangle({
        x: margin,
        y: rowBottom,
        width: tableWidth,
        height: rowHeight,
        color: alternateRow,
      });
    }

    const date = day.date.toISOString().slice(0, 10).split('-').reverse().join('/');
    const weekday = capitalize(weekdayFormat.format(day.date));
    const reading = reference(day.chapters).replaceAll('–', '-');
    const readingWidth = checkboxX - referenceX - 14;
    const readingSize = Math.min(10.4, readingWidth / font.widthOfTextAtSize(reading, 1));

    page.drawText(date, { x: dateX, y: baseline, font: bold, size: 10, color: green });
    page.drawText(weekday, { x: weekdayX, y: baseline, font, size: 10, color: muted });
    page.drawText(reading, { x: referenceX, y: baseline, font, size: readingSize, color: ink });
    page.drawRectangle({
      x: checkboxX,
      y: baseline - 1,
      width: 9,
      height: 9,
      borderColor: muted,
      borderWidth: 0.75,
    });
  }

  const tableBottom = headerBottom - days.length * rowHeight;
  page.drawLine({
    start: { x: margin, y: tableBottom },
    end: { x: tableRight, y: tableBottom },
    thickness: 0.75,
    color: line,
  });
}

function drawFooter(page: PDFPage, pageNumber: number, pageTotal: number, font: PDFFont) {
  page.drawLine({
    start: { x: margin, y: 62 },
    end: { x: tableRight, y: 62 },
    thickness: 0.75,
    color: line,
  });
  page.drawText('Bíblia em um ano', { x: margin, y: 45, font, size: 9, color: muted });

  const pageLabel = `Página ${pageNumber} de ${pageTotal}`;
  page.drawText(pageLabel, {
    x: tableRight - font.widthOfTextAtSize(pageLabel, 9),
    y: 45,
    font,
    size: 9,
    color: muted,
  });
}

export async function createPlanPdf(year: number, plan: readonly Day[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Verbo365 - Plano anual de leitura de ${year}`);
  pdf.setAuthor('Verbo365');
  pdf.setLanguage('pt-BR');

  const [font, bold] = await Promise.all([
    pdf.embedFont(StandardFonts.Helvetica),
    pdf.embedFont(StandardFonts.HelveticaBold),
  ]);
  const months = Array.from({ length: 12 }, (): Day[] => []);
  for (const day of plan) {
    months[day.date.getUTCMonth()].push(day);
  }

  for (const [month, days] of months.entries()) {
    const page = pdf.addPage(PageSizes.A4);
    drawHeader(page, month, year, days.length, font, bold);
    drawReadings(page, days, font, bold);
    drawFooter(page, month + 1, months.length, font);
  }

  return pdf.save();
}
