import { useMemo, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { Link } from 'react-router-dom';

const articles = [
  {
    topic: 'Getting started',
    title: 'How do I access my business workspace?',
    body: 'Sign in with the account created for your business. If you do not have an account, use Create an account. Business access is scoped to the permissions assigned to your user.',
    keywords: 'login account registration access',
    href: '/login',
    link: 'Go to sign in',
  },
  {
    topic: 'Products and inventory',
    title: 'How should I set up products and stock?',
    body: 'Add products with their selling price, cost, unit, and reorder level. Record stock through a purchase receipt or a reasoned stock adjustment so movements remain traceable.',
    keywords: 'product inventory stock reorder cost',
    href: '/products',
    link: 'Open products',
  },
  {
    topic: 'Sales',
    title: 'What happens when I record a sale?',
    body: 'A completed sale records its line items and payment information and updates stock. New sale lines keep a snapshot of unit cost for later profitability analysis.',
    keywords: 'sale pos point of sale payment stock',
    href: '/pos',
    link: 'Open point of sale',
  },
  {
    topic: 'Purchasing',
    title: 'How do purchase receipts affect stock and cost?',
    body: 'Record the quantities actually received against a purchase order. Received stock is added to inventory and new purchase costs are used to update weighted-average cost, including recorded freight.',
    keywords: 'purchase supplier order receipt receiving freight weighted average',
    href: '/purchases',
    link: 'Open purchase orders',
  },
  {
    topic: 'Expenses and finance',
    title: 'When are expenses included in profit summaries?',
    body: 'Expenses must be approved before they are included in reported net-profit summaries. Review the approval status and business date before relying on a financial total.',
    keywords: 'expense approval net profit financial',
    href: '/expenses',
    link: 'Open expenses',
  },
  {
    topic: 'Reports and risk',
    title: 'Are risk scores and forecasts guaranteed predictions?',
    body: 'No. Risk indicators and forecasts are decision-support tools based on available records. A forecast is withheld when the history is insufficient, and model intervals are not guaranteed probability ranges.',
    keywords: 'risk score forecast prediction ai analysis',
    href: '/reports',
    link: 'Open reports',
  },
  {
    topic: 'Business settings',
    title: 'How do I update business details and financial defaults?',
    body: 'Use Business profile in Settings to edit the business identity, currency, timezone, operating preferences, and financial targets. Save the form to apply changes.',
    keywords: 'settings profile currency timezone business configuration',
    href: '/settings',
    link: 'Open settings',
  },
  {
    topic: 'Account access',
    title: 'How do I reset a forgotten password?',
    body: 'Open Forgot password on the sign-in page and submit the email address associated with the account. Password-reset email delivery must be enabled by the system administrator.',
    keywords: 'password reset forgot email recovery',
    href: '/forgot-password',
    link: 'Reset password',
  },
  {
    topic: 'Language and assistant',
    title: 'Which languages does the business assistant support?',
    body: 'The business assistant accepts questions in English and Kiswahili and answers from authorized business records. Its guidance is rule-based and should be reviewed by a person.',
    keywords: 'language Kiswahili Swahili assistant chatbot',
    href: '/assistant',
    link: 'Open business assistant',
  },
];

const topics = ['All topics', ...new Set(articles.map((article) => article.topic))];

export function SupportCenter() {
  const [query, setQuery] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('All topics');
  const filteredArticles = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return articles.filter((article) => {
      const matchesTopic = selectedTopic === 'All topics' || article.topic === selectedTopic;
      const searchableText = `${article.topic} ${article.title} ${article.body} ${article.keywords}`.toLocaleLowerCase();
      return matchesTopic && (!normalizedQuery || searchableText.includes(normalizedQuery));
    });
  }, [query, selectedTopic]);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="rounded-2xl bg-[#0b1f3a] px-6 py-8 text-white sm:px-8">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-blue-200">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-blue-200">Smart Risk help</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">How can we help?</h1>
          </div>
        </div>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-300">
          Search practical guidance for the business workflows currently available in the system.
        </p>
        <label className="mt-6 flex min-h-12 items-center gap-3 rounded-xl bg-white px-4 text-slate-500 focus-within:ring-4 focus-within:ring-blue-300/30">
          <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="sr-only">Search help articles</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search sales, inventory, expenses, passwords…"
            className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
          />
        </label>
      </header>

      <div className="mt-7 flex flex-wrap gap-2" aria-label="Filter help topics">
        {topics.map((topic) => (
          <button
            key={topic}
            type="button"
            aria-pressed={selectedTopic === topic}
            onClick={() => setSelectedTopic(topic)}
            className={`min-h-10 rounded-full px-4 text-sm font-medium transition ${
              selectedTopic === topic
                ? 'bg-blue-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:text-blue-700'
            }`}
          >
            {topic}
          </button>
        ))}
      </div>

      <section className="mt-6 space-y-3" aria-label="Help articles">
        <p className="sr-only" aria-live="polite">
          {filteredArticles.length} help articles found
        </p>
        {filteredArticles.map((article) => (
          <details key={article.title} className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <summary className="cursor-pointer list-none pr-6 text-sm font-semibold text-slate-900 marker:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
              <span>{article.title}</span>
              <span className="float-right text-xs font-medium text-slate-400">{article.topic}</span>
            </summary>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-slate-600">{article.body}</p>
            <Link to={article.href} className="mt-4 inline-flex min-h-10 items-center text-sm font-semibold text-blue-700 hover:text-blue-900">
              {article.link}
            </Link>
          </details>
        ))}
        {filteredArticles.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center">
            <p className="font-semibold text-slate-800">No matching help articles</p>
            <p className="mt-2 text-sm text-slate-500">Try another search or choose a different topic.</p>
            <button
              type="button"
              onClick={() => { setQuery(''); setSelectedTopic('All topics'); }}
              className="mt-4 min-h-10 rounded-lg bg-white px-4 text-sm font-semibold text-blue-700 ring-1 ring-slate-200 hover:bg-blue-50"
            >
              Clear filters
            </button>
          </div>
        )}
      </section>

      <footer className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-5">
        <p className="text-sm font-semibold text-slate-900">Still need help?</p>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          Contact your system administrator for account access, password-reset delivery, or help with your business data.
        </p>
        <Link to="/login" className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-blue-700 hover:text-blue-900">
          Go to sign in
        </Link>
      </footer>
    </main>
  );
}
