import { Download, FileText } from 'lucide-react';
import { useState } from 'react';
import type { Day } from './plan.ts';

export function PdfView({ year, plan }: { year: number; plan: readonly Day[] }) {
  const [status, setStatus] = useState<'idle' | 'preparing' | 'error'>('idle');
  const preparing = status === 'preparing';

  async function downloadPlan() {
    setStatus('preparing');

    try {
      const { createPlanPdf } = await import('./planPdf.ts');
      const bytes = await createPlanPdf(year, plan);
      const file = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = `verbo365-plano-${year}.pdf`;
      document.body.append(link);

      try {
        link.click();
        setStatus('idle');
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
    } catch {
      setStatus('error');
    }
  }

  return (
    <section className="panel pdf-panel" aria-labelledby="pdf-title">
      <span className="pdf-panel-icon">
        <FileText size={24} strokeWidth={1.65} aria-hidden="true" />
      </span>
      <div className="pdf-copy">
        <h2 id="pdf-title">Plano anual de {year}</h2>
        <p>Todas as leituras de Gênesis a Apocalipse, com espaço para marcar cada dia.</p>
        <p className="pdf-details">12 páginas A4, uma por mês</p>
      </div>
      <button
        type="button"
        className="primary-button pdf-download-button"
        disabled={preparing}
        aria-busy={preparing}
        onClick={downloadPlan}
      >
        <Download size={18} aria-hidden="true" />
        {preparing ? 'Preparando PDF…' : 'Baixar plano em PDF'}
      </button>
      {status === 'error' && (
        <p className="pdf-error" role="alert">
          O PDF não pôde ser gerado. Tente novamente.
        </p>
      )}
    </section>
  );
}
