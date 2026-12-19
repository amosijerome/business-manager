import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Boxes,
  Check,
  ChevronDown,
  CircleDollarSign,
  Database,
  FlaskConical,
  LineChart,
  LockKeyhole,
  Menu,
  PackageSearch,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  Users,
  X,
  Zap,
} from 'lucide-react';

type Language = 'en' | 'sw';

const capabilities = [
  {
    icon: LineChart,
    title: 'Sales & demand forecasting',
    text: 'Turn historical sales into practical outlooks for revenue, product demand, and stock requirements.',
    details: 'Compare recent and previous periods, review the data behind each trend, and plan replenishment. Forecasts are advisory and shown only when there is enough history.',
  },
  {
    icon: ShieldCheck,
    title: 'Explainable risk assessment',
    text: 'Understand financial, inventory, supplier, customer, and operational risk with transparent evidence.',
    details: 'Review contributing signals and recommendations alongside their source records. Risk scores are decision-support indicators, not guarantees of future loss.',
  },
  {
    icon: PackageSearch,
    title: 'Product profitability',
    text: 'See sales, cost, margins, turnover, and slow-moving inventory for every product.',
    details: 'Sale-time cost records support gross-profit analysis. When historical costs are missing, the system identifies the limitation instead of guessing.',
  },
  {
    icon: Boxes,
    title: 'Inventory optimization',
    text: 'Spot reorder needs, expiry exposure, dead stock, and branch-level stock differences.',
    details: 'Track current quantities, reorder points, stock movement, and product batches to help staff prioritize a manual review.',
  },
  {
    icon: CircleDollarSign,
    title: 'Financial clarity',
    text: 'Review revenue, approved expenses, cash flow, customer debt, supplier obligations, and targets.',
    details: 'Separate recorded sales, approved expenses, and balances due so owners can understand the inputs behind the reported totals.',
  },
  {
    icon: Sparkles,
    title: 'AI business advisor',
    text: 'Ask business questions and receive evidence-based answers grounded in your own records.',
    details: 'The advisor uses authorized business records and supports English and Kiswahili prompts. Its responses are guidance for human review, not professional financial advice.',
  },
];

const workflow = [
  {
    step: '01',
    title: 'Connect your operations',
    text: 'Capture products, purchases, sales, expenses, customers, suppliers, and branch activity in one system.',
  },
  {
    step: '02',
    title: 'Measure what matters',
    text: 'The platform calculates financial performance, stock signals, product classification, and risk factors.',
  },
  {
    step: '03',
    title: 'Act with confidence',
    text: 'Get explainable recommendations, alerts, reports, and forecasts for your next business decision.',
  },
];

const faqs = [
  {
    question: 'Is the forecasting result guaranteed?',
    answer: 'No. Forecasts are evidence-based estimates produced from available records. The system clearly shows availability limits and model metrics rather than presenting estimates as guarantees.',
  },
  {
    question: 'Can it support multiple branches?',
    answer: 'Yes. The platform supports branch-scoped operations, branch inventory, tenant separation, and branch-aware reporting.',
  },
  {
    question: 'How is business data protected?',
    answer: 'The platform uses authenticated sessions, permission-based access, tenant isolation, audit trails, validation, and secure password and token handling.',
  },
  {
    question: 'Does the system replace an accountant or financial adviser?',
    answer: 'No. It provides decision support and transparent operational analysis. Final accounting, tax, and financial decisions should be confirmed by a qualified professional.',
  },
];

const swahiliCopy: Record<string, string> = {
  'Retail intelligence platform': 'Jukwaa la taarifa za biashara ya rejareja',
  'Main navigation': 'Urambazaji mkuu',
  Platform: 'Jukwaa',
  Capabilities: 'Uwezo',
  'Sample analysis': 'Uchambuzi wa mfano',
  Security: 'Usalama',
  FAQ: 'Maswali',
  'Sign in': 'Ingia',
  'View sample analysis': 'Tazama uchambuzi wa mfano',
  Language: 'Lugha',
  'Toggle navigation': 'Fungua au funga urambazaji',
  'Evidence-based retail decision support': 'Msaada wa maamuzi ya rejareja unaotegemea ushahidi',
  'Know the risk.': 'Tambua hatari.',
  'Protect the growth.': 'Linda ukuaji.',
  'An AI-powered management and risk platform that turns daily retail records into clear forecasts, inventory actions, financial insights, and explainable recommendations.': 'Jukwaa la usimamizi na tathmini ya hatari linalotumia akili bandia kubadilisha rekodi za kila siku za rejareja kuwa makadirio, hatua za usimamizi wa bidhaa, taarifa za fedha na mapendekezo yanayoelezeka.',
  'Open the platform': 'Fungua mfumo',
  'Try sample analysis': 'Jaribu uchambuzi wa mfano',
  'Actual business records': 'Rekodi halisi za biashara',
  'Explainable analysis': 'Uchambuzi unaoelezeka',
  'Role-based access': 'Ufikiaji kulingana na jukumu',
  'EXECUTIVE OVERVIEW': 'MUHTASARI WA UONGOZI',
  'Monthly sales': 'Mauzo ya mwezi',
  'Live record': 'Rekodi za mfumo',
  Trending: 'Mwelekeo',
  'Gross profit': 'Faida ghafi',
  'Cost-aware': 'Inazingatia gharama',
  Calculated: 'Imehesabiwa',
  'Risk status': 'Hali ya hatari',
  '0–100 score': 'Alama ya 0–100',
  Explained: 'Imeelezwa',
  'Sales & profit trend': 'Mwelekeo wa mauzo na faida',
  'Recorded performance': 'Matokeo yaliyorekodiwa',
  'Risk factors': 'Vihatarishi',
  'Low stock': 'Bidhaa chache',
  'Profit margin': 'Faida ya mauzo',
  'Debt aging': 'Madeni yaliyochelewa',
  'One operational intelligence platform': 'Jukwaa moja la taarifa za shughuli',
  'From transactions to decisions': 'Kutoka miamala hadi maamuzi',
  'Replace disconnected records and spreadsheets with a secure, live view of retail operations and business risk.': 'Badilisha rekodi zilizotawanyika na lahajedwali kuwa mtazamo salama na wa sasa wa shughuli na hatari za biashara ya rejareja.',
  'Connect your operations': 'Unganisha shughuli zako',
  'Capture products, purchases, sales, expenses, customers, suppliers, and branch activity in one system.': 'Rekodi bidhaa, manunuzi, mauzo, matumizi, wateja, wasambazaji na shughuli za matawi katika mfumo mmoja.',
  'Measure what matters': 'Pima mambo muhimu',
  'The platform calculates financial performance, stock signals, product classification, and risk factors.': 'Mfumo huhesabu matokeo ya fedha, ishara za bidhaa, uainishaji wa bidhaa na vihatarishi.',
  'Act with confidence': 'Chukua hatua kwa uelewa',
  'Get explainable recommendations, alerts, reports, and forecasts for your next business decision.': 'Pata mapendekezo yanayoelezeka, tahadhari, ripoti na makadirio ya kusaidia maamuzi yako.',
  'Core capabilities': 'Uwezo mkuu',
  'Built for real retail decisions': 'Imeundwa kwa maamuzi halisi ya rejareja',
  'Explore sample analysis': 'Chunguza uchambuzi wa mfano',
  'Sales & demand forecasting': 'Makadirio ya mauzo na mahitaji',
  'Turn historical sales into practical outlooks for revenue, product demand, and stock requirements.': 'Tumia historia ya mauzo kupata mwelekeo wa mapato, mahitaji ya bidhaa na kiasi cha bidhaa kinachohitajika.',
  'Explainable risk assessment': 'Tathmini ya hatari inayoelezeka',
  'Understand financial, inventory, supplier, customer, and operational risk with transparent evidence.': 'Elewa hatari za fedha, bidhaa, wasambazaji, wateja na shughuli kwa ushahidi unaoonekana.',
  'Product profitability': 'Faida ya kila bidhaa',
  'See sales, cost, margins, turnover, and slow-moving inventory for every product.': 'Angalia mauzo, gharama, faida, mzunguko wa bidhaa na bidhaa zinazouzwa polepole.',
  'Inventory optimization': 'Usimamizi wa bidhaa',
  'Spot reorder needs, expiry exposure, dead stock, and branch-level stock differences.': 'Tambua bidhaa za kuagiza, zilizo karibu kuisha muda, zilizolala na tofauti za bidhaa kati ya matawi.',
  'Financial clarity': 'Uwazi wa kifedha',
  'Review revenue, approved expenses, cash flow, customer debt, supplier obligations, and targets.': 'Kagua mapato, matumizi yaliyoidhinishwa, mtiririko wa fedha, madeni ya wateja, madeni ya wasambazaji na malengo.',
  'AI business advisor': 'Mshauri wa biashara wa AI',
  'Ask business questions and receive evidence-based answers grounded in your own records.': 'Uliza maswali ya biashara na upate majibu yanayotegemea rekodi zako.',
  'Compare recent and previous periods, review the data behind each trend, and plan replenishment. Forecasts are advisory and shown only when there is enough history.': 'Linganisha vipindi vya sasa na vilivyotangulia, kagua data ya kila mwelekeo na panga ujazaji wa bidhaa. Makadirio ni mwongozo na huonyeshwa tu kukiwa na historia ya kutosha.',
  'Review contributing signals and recommendations alongside their source records. Risk scores are decision-support indicators, not guarantees of future loss.': 'Kagua ishara na mapendekezo pamoja na rekodi zake. Alama za hatari ni viashiria vya kusaidia maamuzi, si uhakikisho wa hasara za baadaye.',
  'Sale-time cost records support gross-profit analysis. When historical costs are missing, the system identifies the limitation instead of guessing.': 'Rekodi ya gharama wakati wa mauzo husaidia uchambuzi wa faida ghafi. Gharama za zamani zisipokuwepo, mfumo huonyesha upungufu huo badala ya kubuni makadirio.',
  'Track current quantities, reorder points, stock movement, and product batches to help staff prioritize a manual review.': 'Fuatilia kiasi kilichopo, kiwango cha kuagiza tena, mabadiliko ya bidhaa na makundi ya bidhaa ili kusaidia timu kupanga ukaguzi.',
  'Separate recorded sales, approved expenses, and balances due so owners can understand the inputs behind the reported totals.': 'Tenganisha mauzo yaliyorekodiwa, matumizi yaliyoidhinishwa na salio linalodaiwa ili kuelewa taarifa zilizotumika kupata jumla.',
  'The advisor uses authorized business records and supports English and Kiswahili prompts. Its responses are guidance for human review, not professional financial advice.': 'Mshauri hutumia rekodi za biashara ambazo una ruhusa ya kuona na husaidia maswali ya Kiingereza na Kiswahili. Majibu ni mwongozo wa kukaguliwa na mtu, si ushauri rasmi wa fedha.',
  'Read more': 'Soma zaidi',
  'Read less': 'Soma kidogo',
  'See the whole business, without losing the detail': 'Ona biashara nzima bila kupoteza maelezo',
  'Purpose-built views help owners and teams move quickly from a high-level executive view to individual product, customer, supplier, branch, and transaction analysis.': 'Kurasa maalumu huwasaidia wamiliki na timu kutoka kwenye muhtasari wa jumla hadi uchambuzi wa bidhaa, wateja, wasambazaji, matawi na miamala.',
  'Retail operations': 'Shughuli za rejareja',
  'Products, sales, POS, purchasing, stock and expenses': 'Bidhaa, mauzo, POS, manunuzi, bidhaa zilizopo na matumizi',
  'People & branches': 'Watu na matawi',
  'Role permissions, branch scope and activity trails': 'Ruhusa za majukumu, mipaka ya matawi na historia ya shughuli',
  'Practical alerts': 'Tahadhari za vitendo',
  'Low stock, debt aging, expiry and abnormal movements': 'Bidhaa chache, madeni ya zamani, muda wa bidhaa na mabadiliko yasiyo ya kawaida',
  'Decision records': 'Rekodi za maamuzi',
  'Assessment history and evidence retained for review': 'Historia ya tathmini na ushahidi wa kukaguliwa',
  'Risk intelligence': 'Taarifa za hatari',
  'Business assessment': 'Tathmini ya biashara',
  Financial: 'Fedha',
  Moderate: 'Wastani',
  Inventory: 'Bidhaa',
  Elevated: 'Juu kiasi',
  Operations: 'Shughuli',
  Low: 'Chini',
  'Recommended next action': 'Hatua inayopendekezwa',
  'Review the products with low turnover and compare reorder quantities against recent demand.': 'Kagua bidhaa zinazouzwa polepole na linganisha kiasi cha kuagiza tena na mahitaji ya hivi karibuni.',
  'Security by design': 'Usalama umejengwa ndani',
  'Control access. Protect every business record.': 'Dhibiti ufikiaji. Linda kila rekodi ya biashara.',
  'Tenant isolation': 'Utenganishaji wa biashara',
  'Business and branch boundaries are enforced across operational data.': 'Mipaka ya biashara na matawi hutumika katika rekodi za shughuli.',
  'Role-based permissions': 'Ruhusa kulingana na jukumu',
  'Users receive only the modules and actions assigned to their role.': 'Watumiaji hupewa moduli na vitendo vilivyoidhinishwa kwa jukumu lao pekee.',
  'Audit visibility': 'Ufuatiliaji wa ukaguzi',
  'Authentication and administrative activity can be reviewed through the audit trail.': 'Shughuli za kuingia na usimamizi zinaweza kukaguliwa kwenye historia ya mfumo.',
  'Data validation': 'Uhakiki wa data',
  'API inputs are validated and financial operations use transactional database updates.': 'Taarifa za API hukaguliwa na shughuli za fedha hutumia masasisho ya hifadhidata ya pamoja.',
  'Decision quality': 'Ubora wa maamuzi',
  'Designed for confidence—not blind automation': 'Imeundwa kwa uaminifu, si uwekaji wa otomatiki usiodhibitiwa',
  'Evidence shown': 'Ushahidi unaonekana',
  'Results identify the records and factors supporting each assessment.': 'Matokeo yanaonyesha rekodi na sababu zilizotumika katika tathmini.',
  'Limitations disclosed': 'Mipaka inaelezwa',
  'Insufficient or incomplete data is reported instead of being silently estimated.': 'Data isiyokamilika huonyeshwa badala ya kukadiriwa kimyakimya.',
  'Human control': 'Udhibiti wa binadamu',
  'Critical transactions and approvals remain visible and permission-controlled.': 'Miamala muhimu na idhini hubaki wazi na kudhibitiwa kwa ruhusa.',
  'Frequently asked': 'Maswali yanayoulizwa mara nyingi',
  'Answers before you start': 'Majibu kabla hujaanza',
  'Need a direct conversation about your operations or deployment?': 'Unahitaji kuzungumza kuhusu shughuli au uwekaji wa mfumo?',
  'Contact the system administrator': 'Wasiliana na msimamizi wa mfumo',
  'Is the forecasting result guaranteed?': 'Je, makadirio ya mauzo yanahakikishiwa?',
  'No. Forecasts are evidence-based estimates produced from available records. The system clearly shows availability limits and model metrics rather than presenting estimates as guarantees.': 'Hapana. Makadirio ni tathmini zinazotegemea rekodi zilizopo. Mfumo huonyesha mipaka ya data na vipimo badala ya kuwasilisha makadirio kama uhakika.',
  'Can it support multiple branches?': 'Je, mfumo unaunga mkono matawi mengi?',
  'Yes. The platform supports branch-scoped operations, branch inventory, tenant separation, and branch-aware reporting.': 'Ndiyo. Mfumo unaunga mkono shughuli na bidhaa za matawi, utenganishaji wa biashara na ripoti zinazozingatia matawi.',
  'How is business data protected?': 'Data ya biashara inalindwaje?',
  'The platform uses authenticated sessions, permission-based access, tenant isolation, audit trails, validation, and secure password and token handling.': 'Mfumo hutumia vipindi vya kuingia vilivyothibitishwa, ruhusa, utenganishaji wa biashara, historia ya ukaguzi, uhakiki na utunzaji salama wa nywila na tokeni.',
  'Does the system replace an accountant or financial adviser?': 'Je, mfumo unachukua nafasi ya mhasibu au mshauri wa fedha?',
  'No. It provides decision support and transparent operational analysis. Final accounting, tax, and financial decisions should be confirmed by a qualified professional.': 'Hapana. Unatoa msaada wa maamuzi na uchambuzi unaoelezeka. Maamuzi ya uhasibu, kodi na fedha yahakikiwe na mtaalamu anayestahili.',
  'Move forward with evidence': 'Songa mbele kwa kutumia ushahidi',
  'Bring every retail decision into focus.': 'Fanya kila uamuzi wa rejareja uwe wazi.',
  'Try the interactive sample analysis without creating an account. For access to your business workspace, sign in or contact your system administrator.': 'Jaribu uchambuzi wa mfano bila kufungua akaunti. Ili kufikia eneo la biashara yako, ingia au wasiliana na msimamizi wa mfumo.',
  'Contact administrator': 'Wasiliana na msimamizi',
  'AI-powered retail management, risk assessment, forecasting, and decision support.': 'Usimamizi wa rejareja unaotumia akili bandia, tathmini ya hatari, makadirio na msaada wa maamuzi.',
  Product: 'Bidhaa',
  Access: 'Ufikiaji',
  'Decision support is not a guarantee of financial outcomes.': 'Msaada wa maamuzi si dhamana ya matokeo ya kifedha.',
};

function getInitialLanguage(): Language {
  return localStorage.getItem('smart-risk-language') === 'sw' ? 'sw' : 'en';
}

function Brand({ inverted = false, subtitle }: { inverted?: boolean; subtitle: string }) {
  return (
    <Link to="/" className="flex items-center gap-3">
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${inverted ? 'bg-white text-[#0b1f3a]' : 'bg-[#0b1f3a] text-white'} shadow-[0_8px_24px_rgba(11,31,58,.16)]`}>
        <BarChart3 className="h-5 w-5" />
      </span>
      <span>
        <span className={`block text-[15px] font-bold tracking-tight ${inverted ? 'text-white' : 'text-[#0b1f3a]'}`}>SMART RISK</span>
        <span className={`block text-[11px] ${inverted ? 'text-slate-400' : 'text-slate-500'}`}>{subtitle}</span>
      </span>
    </Link>
  );
}

export function Landing() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [language, setLanguage] = useState<Language>(getInitialLanguage);
  const [expandedCapability, setExpandedCapability] = useState<number | null>(null);
  const t = (text: string) => language === 'sw' ? swahiliCopy[text] || text : text;

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = language === 'sw'
      ? 'Smart Risk | Akili Bandia kwa Biashara ya Rejareja'
      : 'Smart Risk | AI-Powered Retail Intelligence';
    localStorage.setItem('smart-risk-language', language);
  }, [language]);

  const closeMobile = () => setMobileOpen(false);

  const languageSelector = (id: string) => (
    <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700">
      <span>{t('Language')}</span>
      <select
        id={id}
        aria-label={t('Language')}
        value={language}
        onChange={(event) => {
          const selectedLanguage = event.target.value;
          if (selectedLanguage === 'en' || selectedLanguage === 'sw') {
            setLanguage(selectedLanguage);
          }
        }}
        className="bg-transparent font-semibold text-slate-900 outline-none"
      >
        <option value="en">English</option>
        <option value="sw">Kiswahili</option>
      </select>
    </label>
  );

  return (
    <div className="min-h-screen overflow-hidden bg-white text-slate-800">
      <header className="fixed inset-x-0 top-0 z-50 border-b border-slate-200/70 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-[1180px] items-center justify-between px-5 lg:px-8">
          <Brand subtitle={t('Retail intelligence platform')} />
          <nav className="hidden items-center gap-7 lg:flex" aria-label={t('Main navigation')}>
            <a href="#platform" className="text-sm font-semibold text-slate-600 hover:text-[#0b1f3a]">{t('Platform')}</a>
            <a href="#capabilities" className="text-sm font-semibold text-slate-600 hover:text-[#0b1f3a]">{t('Capabilities')}</a>
            <Link to="/sample-analysis" className="text-sm font-semibold text-slate-600 hover:text-[#0b1f3a]">{t('Sample analysis')}</Link>
            <a href="#security" className="text-sm font-semibold text-slate-600 hover:text-[#0b1f3a]">{t('Security')}</a>
            <a href="#faq" className="text-sm font-semibold text-slate-600 hover:text-[#0b1f3a]">{t('FAQ')}</a>
          </nav>
          <div className="hidden items-center gap-3 lg:flex">
            {languageSelector('desktop-language')}
            <Link to="/login" className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100">{t('Sign in')}</Link>
            <Link to="/sample-analysis" className="primary-button">{t('View sample analysis')} <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 lg:hidden"
            aria-expanded={mobileOpen}
            aria-label={t('Toggle navigation')}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {mobileOpen && (
          <nav className="border-t border-slate-100 bg-white px-5 py-5 lg:hidden" aria-label={t('Main navigation')}>
            <div className="mx-auto flex max-w-[1180px] flex-col gap-1">
              {[
                ['Platform', '#platform'],
                ['Capabilities', '#capabilities'],
                ['Sample analysis', '/sample-analysis'],
                ['Security', '#security'],
                ['FAQ', '#faq'],
              ].map(([label, href]) => (
                <a key={href} href={href} onClick={closeMobile} className="rounded-xl px-3 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">{t(label)}</a>
              ))}
              {languageSelector('mobile-language')}
              <Link to="/sample-analysis" onClick={closeMobile} className="primary-button mt-3 w-full">{t('View sample analysis')} <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </nav>
        )}
      </header>

      <main>
        <section className="relative overflow-hidden bg-[#07182d] pt-[72px]">
          <div className="absolute inset-0 opacity-90" style={{ backgroundImage: 'radial-gradient(circle at 82% 18%, rgba(59,130,246,.28), transparent 24%), radial-gradient(circle at 12% 82%, rgba(14,165,233,.12), transparent 22%)' }} />
          <div className="relative mx-auto grid min-h-[680px] max-w-[1180px] items-center gap-12 px-5 py-16 lg:grid-cols-[.92fr_1.08fr] lg:px-8 lg:py-20">
            <div className="max-w-[620px]">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-300/20 bg-blue-400/10 px-3.5 py-2 text-xs font-semibold text-blue-200">
                <Sparkles className="h-3.5 w-3.5" />
                {t('Evidence-based retail decision support')}
              </div>
              <h1 className="mt-7 text-[42px] font-bold leading-[1.05] tracking-[-0.035em] text-white sm:text-[54px] lg:text-[62px]">
                {t('Know the risk.')}<br />
                <span className="text-blue-400">{t('Protect the growth.')}</span>
              </h1>
              <p className="mt-6 max-w-[580px] text-lg leading-8 text-slate-300">
                {t('An AI-powered management and risk platform that turns daily retail records into clear forecasts, inventory actions, financial insights, and explainable recommendations.')}
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Link to="/login" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-500 px-6 text-sm font-bold text-white shadow-[0_16px_40px_rgba(59,130,246,.28)] hover:bg-blue-400">
                  {t('Open the platform')} <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/sample-analysis" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-6 text-sm font-bold text-white hover:bg-white/10">
                  <FlaskConical className="h-4 w-4" /> {t('Try sample analysis')}
                </Link>
              </div>
              <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-xs font-semibold text-slate-400">
                {['Actual business records', 'Explainable analysis', 'Role-based access'].map((item) => (
                  <span key={item} className="flex items-center gap-2"><Check className="h-4 w-4 text-blue-400" />{t(item)}</span>
                ))}
              </div>
            </div>

            <div className="relative mx-auto w-full max-w-[590px] lg:mx-0 lg:ml-auto">
              <div className="absolute -inset-8 rounded-full bg-blue-500/[0.06] blur-3xl" />
              <div className="relative overflow-hidden rounded-[24px] border border-white/10 bg-white/[0.07] p-2.5 shadow-[0_35px_100px_rgba(0,0,0,.38)] backdrop-blur">
                <div className="overflow-hidden rounded-[18px] border border-slate-200 bg-[#f8fafc]">
                  <div className="flex h-12 items-center justify-between border-b border-slate-200 bg-white px-4">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                    </div>
                    <span className="text-[11px] font-bold text-slate-400">{t('EXECUTIVE OVERVIEW')}</span>
                    <div className="h-7 w-7 rounded-full bg-[#0b1f3a]" />
                  </div>
                  <div className="p-4 sm:p-5">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {[
                        ['Monthly sales', 'Live record', 'Trending'],
                        ['Gross profit', 'Cost-aware', 'Calculated'],
                        ['Risk status', '0–100 score', 'Explained'],
                      ].map(([label, value, badge], index) => (
                        <div key={label} className={`rounded-xl border border-slate-200 bg-white p-3 ${index === 2 ? 'hidden sm:block' : ''}`}>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t(label)}</p>
                          <p className="mt-2 text-sm font-bold text-slate-900">{t(value)}</p>
                          <p className={`mt-2 inline-flex rounded-full px-2 py-1 text-[9px] font-bold ${index === 2 ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'}`}>{t(badge)}</p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-[1.45fr_.55fr]">
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <div className="flex items-center justify-between">
                          <div><p className="text-xs font-bold text-slate-800">{t('Sales & profit trend')}</p><p className="mt-1 text-[10px] text-slate-400">{t('Recorded performance')}</p></div>
                          <TrendingUp className="h-4 w-4 text-blue-600" />
                        </div>
                        <div className="mt-5 flex h-32 items-end gap-2 border-b border-slate-100">
                          {[42, 58, 49, 68, 61, 82, 76, 91, 84, 96].map((height, index) => (
                            <span key={index} className="flex-1 rounded-t-sm bg-gradient-to-t from-blue-600 to-blue-300" style={{ height: `${height}%`, opacity: 0.55 + index * 0.04 }} />
                          ))}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="text-xs font-bold text-slate-800">{t('Risk factors')}</p>
                        <div className="mt-4 space-y-3">
                          {[['Low stock', '78'], ['Profit margin', '64'], ['Debt aging', '45']].map(([label, score]) => (
                            <div key={label}>
                              <div className="flex justify-between text-[9px] font-semibold text-slate-500"><span>{t(label)}</span><span>{score}</span></div>
                              <div className="mt-1.5 h-1.5 rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-500" style={{ width: `${score}%` }} /></div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="platform" className="bg-white py-20 lg:py-28">
          <div className="mx-auto max-w-[1180px] px-5 lg:px-8">
            <div className="mx-auto max-w-[680px] text-center">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600">{t('One operational intelligence platform')}</p>
              <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-[44px]">{t('From transactions to decisions')}</h2>
              <p className="mt-5 text-base leading-7 text-slate-500">{t('Replace disconnected records and spreadsheets with a secure, live view of retail operations and business risk.')}</p>
            </div>
            <div className="mt-14 grid gap-5 md:grid-cols-3">
              {workflow.map((item) => (
                <article key={item.step} className="surface-card-hover p-6">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-sm font-bold text-blue-700">{item.step}</span>
                  <h3 className="mt-6 text-lg font-bold text-[#0b1f3a]">{t(item.title)}</h3>
                  <p className="mt-3 text-sm leading-6 text-slate-500">{t(item.text)}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="capabilities" className="border-y border-slate-100 bg-[#f5f8fc] py-20 lg:py-28">
          <div className="mx-auto max-w-[1180px] px-5 lg:px-8">
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div className="max-w-[640px]">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600">{t('Core capabilities')}</p>
                <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-[44px]">{t('Built for real retail decisions')}</h2>
              </div>
              <Link to="/sample-analysis" className="secondary-button w-fit">{t('Explore sample analysis')} <ArrowRight className="h-4 w-4" /></Link>
            </div>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {capabilities.map((item, index) => {
                const isExpanded = expandedCapability === index;
                return (
                  <article key={item.title} className="group rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_10px_35px_rgba(15,23,42,.035)] transition duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-[0_18px_45px_rgba(15,23,42,.08)]">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eff6ff] text-blue-700 transition group-hover:bg-blue-600 group-hover:text-white">
                    <item.icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-5 text-[17px] font-bold text-[#0b1f3a]">{t(item.title)}</h3>
                  <p className="mt-3 text-sm leading-6 text-slate-500">{t(item.text)}</p>
                  <p id={`capability-details-${index}`} hidden={!isExpanded} className="mt-3 text-sm leading-6 text-slate-600">{t(item.details)}</p>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={`capability-details-${index}`}
                    onClick={() => setExpandedCapability(isExpanded ? null : index)}
                    className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-semibold text-blue-700 hover:text-blue-900"
                  >
                    {isExpanded ? t('Read less') : t('Read more')} <ChevronDown className={`h-4 w-4 transition ${isExpanded ? 'rotate-180' : ''}`} />
                  </button>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="bg-white py-20 lg:py-28">
          <div className="mx-auto grid max-w-[1180px] items-center gap-12 px-5 lg:grid-cols-2 lg:px-8">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600">{t('Operational overview')}</p>
              <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-[44px]">{t('See the whole business, without losing the detail')}</h2>
              <p className="mt-5 max-w-xl text-base leading-7 text-slate-500">{t('Purpose-built views help owners and teams move quickly from a high-level executive view to individual product, customer, supplier, branch, and transaction analysis.')}</p>
              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                {[
                  { Icon: Store, title: 'Retail operations', text: 'Products, sales, POS, purchasing, stock and expenses' },
                  { Icon: Users, title: 'People & branches', text: 'Role permissions, branch scope and activity trails' },
                  { Icon: Zap, title: 'Practical alerts', text: 'Low stock, debt aging, expiry and abnormal movements' },
                  { Icon: Database, title: 'Decision records', text: 'Assessment history and evidence retained for review' },
                ].map(({ Icon, title, text }) => (
                  <div key={title} className="flex gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><Icon className="h-4 w-4" /></span>
                    <div><p className="text-sm font-bold text-slate-900">{t(title)}</p><p className="mt-1 text-xs leading-5 text-slate-500">{t(text)}</p></div>
                  </div>
                ))}
              </div>
            </div>
            <div className="relative">
              <div className="absolute -inset-8 rounded-[40px] bg-blue-50/70 blur-2xl" />
              <div className="relative rounded-[28px] border border-slate-200 bg-[#0b1f3a] p-5 shadow-[0_30px_70px_rgba(15,23,42,.16)] sm:p-7">
                <div className="flex items-center justify-between">
                  <div><p className="text-xs font-semibold text-blue-300">{t('Risk intelligence')}</p><p className="mt-1 text-xl font-bold text-white">{t('Business assessment')}</p></div>
                  <ShieldCheck className="h-6 w-6 text-blue-400" />
                </div>
                <div className="mt-7 grid grid-cols-3 gap-3">
                  {[
                    ['Financial', 'Moderate', 'bg-amber-400'],
                    ['Inventory', 'Elevated', 'bg-orange-400'],
                    ['Operations', 'Low', 'bg-emerald-400'],
                  ].map(([name, level, color]) => (
                    <div key={name} className="rounded-xl border border-white/10 bg-white/[0.06] p-3">
                      <span className={`block h-1.5 w-8 rounded-full ${color}`} />
                      <p className="mt-3 text-[10px] text-slate-400">{t(name)}</p>
                      <p className="mt-1 text-xs font-bold text-white">{t(level)}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.05] p-4">
                  <p className="text-xs font-bold text-white">{t('Recommended next action')}</p>
                  <p className="mt-2 text-xs leading-5 text-slate-300">{t('Review the products with low turnover and compare reorder quantities against recent demand.')}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="security" className="bg-[#07182d] py-20 text-white lg:py-24">
          <div className="mx-auto grid max-w-[1180px] gap-10 px-5 lg:grid-cols-[.72fr_1.28fr] lg:px-8">
            <div>
              <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-blue-300/20 bg-blue-400/10 text-blue-300"><LockKeyhole className="h-5 w-5" /></span>
              <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-blue-300">{t('Security by design')}</p>
              <h2 className="mt-4 text-3xl font-bold tracking-tight sm:text-[40px]">{t('Control access. Protect every business record.')}</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                ['Tenant isolation', 'Business and branch boundaries are enforced across operational data.'],
                ['Role-based permissions', 'Users receive only the modules and actions assigned to their role.'],
                ['Audit visibility', 'Authentication and administrative activity can be reviewed through the audit trail.'],
                ['Data validation', 'API inputs are validated and financial operations use transactional database updates.'],
              ].map(([title, text]) => (
                <div key={title} className="rounded-2xl border border-white/10 bg-white/[0.05] p-5">
                  <Check className="h-4 w-4 text-blue-400" />
                  <h3 className="mt-4 text-sm font-bold">{t(title)}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-400">{t(text)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-b border-slate-100 bg-white py-20">
          <div className="mx-auto max-w-[1180px] px-5 lg:px-8">
            <div className="mx-auto max-w-[750px] text-center">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600">{t('Decision quality')}</p>
              <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-[40px]">{t('Designed for confidence—not blind automation')}</h2>
            </div>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {[
                ['Evidence shown', 'Results identify the records and factors supporting each assessment.'],
                ['Limitations disclosed', 'Insufficient or incomplete data is reported instead of being silently estimated.'],
                ['Human control', 'Critical transactions and approvals remain visible and permission-controlled.'],
              ].map(([title, text]) => (
                <article key={title} className="rounded-2xl border border-slate-200 p-6 text-center">
                  <Check className="mx-auto h-5 w-5 text-blue-600" />
                  <h3 className="mt-4 text-sm font-bold text-slate-900">{t(title)}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-500">{t(text)}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="faq" className="bg-[#f7f9fc] py-20 lg:py-28">
          <div className="mx-auto grid max-w-[1180px] gap-10 px-5 lg:grid-cols-[.65fr_1.35fr] lg:px-8">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600">{t('Frequently asked')}</p>
              <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-[40px]">{t('Answers before you start')}</h2>
              <p className="mt-5 text-sm leading-7 text-slate-500">{t('Need a direct conversation about your operations or deployment?')}</p>
              <a href="#contact" className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-blue-700">{t('Contact the system administrator')} <ArrowRight className="h-4 w-4" /></a>
            </div>
            <div className="space-y-3">
              {faqs.map((faq, index) => (
                <div key={faq.question} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(openFaq === index ? null : index)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left text-sm font-bold text-slate-900"
                    aria-expanded={openFaq === index}
                  >
                    {t(faq.question)}
                    <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${openFaq === index ? 'rotate-180' : ''}`} />
                  </button>
                  {openFaq === index && <p className="px-5 pb-5 text-sm leading-7 text-slate-500">{t(faq.answer)}</p>}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="contact" className="bg-white py-16">
          <div className="mx-auto max-w-[1180px] px-5 lg:px-8">
            <div className="relative overflow-hidden rounded-[28px] bg-[#0b1f3a] px-6 py-12 text-center text-white sm:px-10">
              <div className="absolute inset-0 opacity-50" style={{ backgroundImage: 'radial-gradient(circle at 20% 20%, rgba(59,130,246,.32), transparent 24%), radial-gradient(circle at 80% 80%, rgba(14,165,233,.18), transparent 22%)' }} />
              <div className="relative">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-300">{t('Move forward with evidence')}</p>
                <h2 className="mx-auto mt-4 max-w-[700px] text-3xl font-bold tracking-tight sm:text-[42px]">{t('Bring every retail decision into focus.')}</h2>
                <p className="mx-auto mt-4 max-w-[620px] text-sm leading-7 text-slate-300">{t('Try the interactive sample analysis without creating an account. For access to your business workspace, sign in or contact your system administrator.')}</p>
                <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
                  <Link to="/sample-analysis" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-500 px-6 text-sm font-bold text-white hover:bg-blue-400">{t('View sample analysis')} <ArrowRight className="h-4 w-4" /></Link>
                  <a href="#contact" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] px-6 text-sm font-bold text-white hover:bg-white/10">{t('Contact administrator')}</a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-[1180px] px-5 py-10 lg:px-8">
          <div className="grid gap-8 md:grid-cols-[1.4fr_.6fr_.6fr]">
            <div>
              <Brand subtitle={t('Retail intelligence platform')} />
              <p className="mt-4 max-w-sm text-sm leading-6 text-slate-500">{t('AI-powered retail management, risk assessment, forecasting, and decision support.')}</p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">{t('Product')}</p>
              <div className="mt-4 space-y-3 text-sm">
                <a href="#platform" className="block text-slate-600 hover:text-blue-700">{t('Platform')}</a>
                <a href="#capabilities" className="block text-slate-600 hover:text-blue-700">{t('Capabilities')}</a>
                <a href="#security" className="block text-slate-600 hover:text-blue-700">{t('Security')}</a>
              </div>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">{t('Access')}</p>
              <div className="mt-4 space-y-3 text-sm">
                <Link to="/login" className="block text-slate-600 hover:text-blue-700">{t('Sign in')}</Link>
                <a href="#contact" className="block text-slate-600 hover:text-blue-700">{t('Contact administrator')}</a>
                <Link to="/sample-analysis" className="block text-slate-600 hover:text-blue-700">{t('Sample analysis')}</Link>
              </div>
            </div>
          </div>
          <div className="mt-9 flex flex-col gap-3 border-t border-slate-100 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
            <p>{t('© 2026 Smart Risk. All rights reserved.')}</p>
            <p>{t('Decision support is not a guarantee of financial outcomes.')}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
