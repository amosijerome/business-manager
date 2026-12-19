import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { isAxiosError } from 'axios';
import { AlertTriangle, Bot, RefreshCw, Send, Sparkles } from 'lucide-react';
import { assistantService } from '../services/assistant.service';
import type { AssistantAnswer } from '../services/assistant.service';
import { riskAssessmentService } from '../services/riskAssessment.service';
import type { RetailRiskAssessment } from '../services/riskAssessment.service';
import { formatCurrency } from '../utils/format';

const cardClass = 'rounded-xl border border-gray-200 bg-white p-5 shadow-sm';
const prompts = [
  'Which products contribute most to business growth?',
  'Which products generate the highest profits?',
  'Which products are causing financial losses?',
  'Which products should I purchase more?',
  'Which products should I reduce or stop purchasing?',
  'What products are experiencing declining demand?',
  'How much stock should I purchase next?',
  'What is the predicted profitability of my business?',
  'What risks could negatively affect my business?',
  'What actions can improve my business performance?',
  'Which products are at risk of running out?',
  'How much profit did I make?',
  'How much money is invested in current inventory?',
  'Ni bidhaa gani zinakaribia kuisha?',
  'Nimepata faida kiasi gani?',
  'Thamani ya bidhaa zangu ni kiasi gani?',
];

function requestError(error: unknown): string {
  if (isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || 'The request failed. Please try again.';
  }
  return error instanceof Error ? error.message : 'The request failed. Please try again.';
}

export function BusinessAssistant() {
  const [assessment, setAssessment] = useState<RetailRiskAssessment | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<AssistantAnswer | null>(null);

  const loadAssessment = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setAssessment(await riskAssessmentService.getAssessment(30));
    } catch (loadError) {
      setError(requestError(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadAssessment(); }, [loadAssessment]);

  const ask = async (event: FormEvent) => {
    event.preventDefault();
    const text = question.trim();
    if (text.length < 2) return;
    setBusy(true);
    setError('');
    try {
      setAnswer(await assistantService.ask(text));
    } catch (askError) {
      setError(requestError(askError));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className={`${cardClass} text-center text-gray-500`}>Loading business records…</div>;
  }

  if (!assessment) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6">
        <p className="font-medium text-red-800">{error || 'Business data could not be loaded.'}</p>
        <button onClick={() => void loadAssessment()} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-medium text-red-700 shadow-sm">
          <RefreshCw className="h-4 w-4" /> Try again
        </button>
      </div>
    );
  }

  const currency = assessment.business.currency;
  const summary = assessment.summary;
  const metrics = [
    { label: 'Sales · last 30 days', value: formatCurrency(summary.salesRevenue, currency) },
    { label: 'Estimated gross profit', value: summary.estimatedGrossProfit === null ? 'Insufficient cost history' : formatCurrency(summary.estimatedGrossProfit, currency) },
    { label: 'Products needing attention', value: summary.productsNeedingAttention.toLocaleString() },
    { label: 'Inventory value at cost', value: summary.stockValueAtCost === null ? 'Insufficient cost data' : formatCurrency(summary.stockValueAtCost, currency) },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-indigo-600" />
            <h1 className="text-2xl font-bold text-gray-900">Business Assistant</h1>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            English and Kiswahili answers use your authorized business records. No external AI provider receives your data.
          </p>
        </div>
        <button onClick={() => void loadAssessment()} className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
          <RefreshCw className="h-4 w-4" /> Refresh records
        </button>
      </header>

      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Business summary">
        {metrics.map((metric) => (
          <div key={metric.label} className={cardClass}>
            <p className="text-sm text-gray-500">{metric.label}</p>
            <p className="mt-2 text-xl font-bold text-gray-900">{metric.value}</p>
          </div>
        ))}
      </section>

      <section className={cardClass} aria-labelledby="assistant-title">
        <div className="mb-4 flex items-center gap-2">
          <Bot className="h-5 w-5 text-indigo-600" />
          <h2 id="assistant-title" className="font-semibold text-gray-900">Ask about your business · Uliza kuhusu biashara yako</h2>
        </div>
        <form onSubmit={(event) => void ask(event)} className="flex flex-col gap-2 sm:flex-row">
          <input
            className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            aria-label="Ask the business assistant"
            maxLength={500}
            placeholder="Ask in English or Kiswahili"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
          />
          <button disabled={busy || question.trim().length < 2} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
            <Send className="h-4 w-4" /> Ask
          </button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {prompts.map((prompt) => (
            <button key={prompt} onClick={() => setQuestion(prompt)} className="rounded-full border border-gray-200 px-3 py-1 text-xs text-gray-600 hover:bg-gray-50">
              {prompt}
            </button>
          ))}
        </div>
        {answer && (
          <div className="mt-4 rounded-lg bg-indigo-50 p-4">
            <p className="font-medium text-indigo-950">{answer.answer}</p>
            {answer.facts.length > 0 && <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-indigo-900">{answer.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul>}
          </div>
        )}
      </section>

      <section className={cardClass} aria-labelledby="risk-title">
        <div className="mb-4 flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-amber-600" />
          <h2 id="risk-title" className="font-semibold text-gray-900">Evidence-based product alerts</h2>
        </div>
        {assessment.products.filter((product) => product.riskReasons.length > 0).length === 0 ? (
          <p className="text-sm text-gray-500">No product alerts for this period.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {assessment.products.filter((product) => product.riskReasons.length > 0).slice(0, 8).map((product) => (
              <li key={product.productId} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-gray-900">{product.name}</p>
                  <span className="text-xs font-semibold uppercase text-amber-700">{product.riskLevel} risk · {product.currentStock} {product.unit} in stock</span>
                </div>
                <p className="mt-1 text-sm text-gray-600">{product.riskReasons.join(' ')}</p>
                <p className="mt-1 text-sm text-indigo-700">{product.recommendation}</p>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-gray-500">
          Alerts are review prompts based on recorded transactions, not findings of misconduct or guaranteed predictions.
        </p>
      </section>
    </div>
  );
}
