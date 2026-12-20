import { useCallback, useEffect, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import {
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import {
  riskAssessmentService,
  type MLAssessmentResult,
  type MLExplainResult,
  type MLExplanation,
  type MLPrediction,
} from '../services/riskAssessment.service';

type MLMethod = 'random_forest' | 'xgboost' | 'ensemble';

const RISK_LEVEL_COLORS: Record<string, string> = {
  critical: 'bg-red-100 text-red-800',
  high: 'bg-orange-100 text-orange-800',
  medium: 'bg-amber-100 text-amber-800',
  low: 'bg-green-100 text-green-800',
};

const METHOD_LABELS: Record<MLMethod, string> = {
  random_forest: 'Random Forest',
  xgboost: 'XGBoost',
  ensemble: 'Ensemble (all models)',
};

export function AIPrediction() {
  const user = useAuthStore((state) => state.user);
  const [period, setPeriod] = useState<7 | 30 | 90 | 365>(30);
  const [method, setMethod] = useState<MLMethod>('ensemble');
  const [assessment, setAssessment] = useState<MLAssessmentResult | null>(null);
  const [explanation, setExplanation] = useState<MLExplainResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const canViewReports = user?.permissions?.includes('reports.view') === true;

  const loadData = useCallback(async () => {
    if (!user?.businessId || !canViewReports) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [assessmentResult, explanationResult] = await Promise.allSettled([
        riskAssessmentService.getMLAssessment(period, method),
        riskAssessmentService.getMLExplain(period, method),
      ]);
      if (assessmentResult.status === 'fulfilled') setAssessment(assessmentResult.value);
      if (explanationResult.status === 'fulfilled') setExplanation(explanationResult.value);
    } catch (requestError) {
      setError(isAxiosError(requestError)
        ? requestError.response?.data?.message || 'ML risk assessment could not be loaded.'
        : requestError instanceof Error ? requestError.message : 'ML risk assessment could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [user?.businessId, canViewReports, period, method, setAssessment, setExplanation, setLoading, setError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const predictionsByLevel = useMemo(() => {
    if (!assessment?.predictions) return { critical: [], high: [], medium: [], low: [] };
    return assessment.predictions.reduce(
      (acc, p) => {
        const level = p.risk_level as keyof typeof acc;
        if (level in acc) acc[level].push(p);
        return acc;
      },
      { critical: [], high: [], medium: [], low: [] } as Record<string, MLPrediction[]>,
    );
  }, [assessment]);

  const explanationsByProduct = useMemo(() => {
    if (!explanation?.explanations) return new Map<number, MLExplanation>();
    return new Map(explanation.explanations.map((e) => [e.product_id, e]));
  }, [explanation]);

  if (!canViewReports) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-gray-900">AI Risk Prediction</h1>
        <p className="text-sm text-gray-500">Request reports.view access from your business administrator to see ML-powered risk predictions.</p>
      </div>
    );
  }

  if (loading) {
    return <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">Evaluating ML risk models…</div>;
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6">
        <p className="font-medium text-red-800">{error}</p>
        <button onClick={() => void loadData()} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-700">
          <RefreshCw className="h-4 w-4" /> Retry
        </button>
      </div>
    );
  }

  const totalProducts = assessment.predictions.length;
  const highRiskCount = predictionsByLevel.high.length + predictionsByLevel.critical.length;
  const anomalyCount = assessment.predictions.filter((p) => p.anomaly_detected).length;

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">AI Risk Prediction</h1>
          <p className="mt-1 text-sm text-gray-500">
            Machine-learning product risk assessment using {METHOD_LABELS[method]}. Models detect anomalies, cluster products by risk profile, and explain drivers with SHAP values.
          </p>
        </div>
        <div className="flex gap-2">
          <select
            value={period}
            onChange={(event) => setPeriod(Number(event.target.value) as 7 | 30 | 90 | 365)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
            <option value={365}>1 year</option>
          </select>
          <select
            value={method}
            onChange={(event) => setMethod(event.target.value as MLMethod)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value="ensemble">Ensemble (all models)</option>
            <option value="random_forest">Random Forest</option>
            <option value="xgboost">XGBoost</option>
          </select>
          <button onClick={() => void loadData()} className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </header>

      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <section aria-label="ML risk summary" className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Products assessed</p>
          <p className="text-2xl font-bold text-gray-900">{totalProducts}</p>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50 p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-red-500">High + critical risk</p>
          <p className="text-2xl font-bold text-red-800">{highRiskCount}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-amber-500">Anomalies detected</p>
          <p className="text-2xl font-bold text-amber-800">{anomalyCount}</p>
        </div>
        <div className="rounded-xl border border-violet-200 bg-violet-50 p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-violet-500">ML method</p>
          <p className="mt-1 text-sm font-bold text-violet-800 capitalize">{METHOD_LABELS[method]}</p>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3" aria-label="Risk distribution and explanations">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">Risk distribution by product</h2>
            <span className="text-xs text-gray-500">{totalProducts} product(s) scored</span>
          </div>
          {totalProducts === 0 ? (
            <p className="text-sm text-gray-500">No products available for ML risk assessment. Add products and record sales to generate predictions.</p>
          ) : (
            <div className="space-y-3">
              {['critical', 'high', 'medium', 'low'].map((level) => {
                const items = predictionsByLevel[level];
                const color = RISK_LEVEL_COLORS[level];
                return (
                  <div key={level} className="border-b border-gray-50 pb-2 last:border-0">
                    <div className="flex items-center justify-between mb-1">
                      <span className={`text-xs font-medium capitalize ${level === 'critical' || level === 'high' ? 'text-red-700' : level === 'medium' ? 'text-amber-700' : 'text-green-700'}`}>
                        {level} risk
                      </span>
                      <span className="text-xs font-bold text-gray-900">{items.length}</span>
                    </div>
                    <div className="h-2 w-full bg-gray-200 rounded-full overflow-hidden">
                      <div className={`h-full ${color}`} style={{ width: `${(items.length / Math.max(totalProducts, 1)) * 100}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-violet-200 bg-violet-50 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-violet-950">Model details</h2>
            <span className="rounded-full bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-violet-700">Machine learning</span>
          </div>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Assessment method</span>
              <span className="font-medium text-gray-900 capitalize">{METHOD_LABELS[method]}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Analysis period</span>
              <span className="font-medium text-gray-900">{period} days</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Products with anomalies</span>
              <span className="font-medium text-gray-900">{anomalyCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">High + critical risk</span>
              <span className="font-medium text-gray-900">{highRiskCount}</span>
            </div>
            {assessment.model_comparison && (
              <div className="pt-3 border-t border-violet-100">
                <p className="text-xs text-violet-700 mb-2">Model comparison available</p>
                <p className="text-xs text-gray-500">Compare Random Forest, XGBoost, and ensemble results for consensus risk scoring.</p>
              </div>
            )}
          </div>
          <p className="mt-4 text-xs text-violet-600">
            ML predictions are decision-support signals, not guaranteed outcomes. Validate with business context before acting.
          </p>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3" aria-label="High-risk products">
        <div className="rounded-xl border border-red-200 bg-red-50 p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-red-950">Products needing review</h2>
            <span className="rounded-full bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-red-700">{highRiskCount}</span>
          </div>
          {highRiskCount === 0 ? (
            <p className="text-sm text-red-800">No high or critical risk products detected.</p>
          ) : (
            <div className="space-y-3">
              {[...predictionsByLevel.critical, ...predictionsByLevel.high].slice(0, 8).map((pred) => {
                const expl = explanationsByProduct.get(pred.product_id);
                return (
                  <div key={pred.product_id} className="rounded-lg border border-red-100 bg-white p-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-bold text-gray-900">Product #{pred.product_id}</p>
                        <p className="mt-0.5 text-xs text-gray-500">Risk score: {pred.risk_score}/100</p>
                      </div>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${pred.risk_level === 'critical' ? 'bg-red-100 text-red-800' : 'bg-orange-100 text-orange-800'}`}>
                        {pred.risk_level}
                      </span>
                    </div>
                    {pred.anomaly_detected && (
                      <p className="mt-2 text-xs text-red-700">
                        <AlertTriangle className="inline h-3 w-3 mr-1" /> Anomaly detected (score: {pred.anomaly_score?.toFixed(2) ?? 'N/A'})
                      </p>
                    )}
                    {expl?.features?.length && (
                      <div className="mt-2">
                        <p className="text-[10px] font-medium text-gray-500 mb-1">Top drivers (SHAP)</p>
                        <div className="flex flex-wrap gap-1">
                          {expl.features.slice(0, 3).map((feat, idx) => (
                            <span key={idx} className={`rounded bg-gray-100 px-2 py-0.5 text-[10px] ${feat.shap_value > 0 ? 'text-red-600' : 'text-gray-600'}`}>
                              {feat.feature}: {feat.shap_value > 0 ? '+' : ''}{feat.shap_value.toFixed(2)}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {highRiskCount > 8 && <p className="mt-2 text-xs text-red-700">+{highRiskCount - 8} more high-risk products</p>}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">SHAP explanations</h2>
            <span className="text-xs text-gray-500">Feature impact per product</span>
          </div>
          {explanation?.explanations?.length === 0 ? (
            <p className="text-sm text-gray-500">No SHAP explanations available. Run the ML assessment to generate explanations.</p>
          ) : (
            <div className="space-y-3">
              {explanation.explanations.slice(0, 6).map((exp) => {
                const pred = assessment?.predictions.find((p) => p.product_id === exp.product_id);
                return (
                  <div key={exp.product_id} className="rounded-lg border border-gray-100 bg-white p-3">
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-sm font-bold text-gray-900">Product #{exp.product_id}</p>
                      {pred && <span className={`text-xs font-bold ${RISK_LEVEL_COLORS[pred.risk_level]}`}>{pred.risk_level} risk</span>}
                    </div>
                    {exp.features?.length ? (
                      <div className="space-y-1">
                        {exp.features.slice(0, 4).map((feat) => (
                          <div key={feat.feature} className="flex items-center gap-2">
                            <span className="text-xs text-gray-600 w-20">{feat.feature}</span>
                            <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                              <div className={`h-full ${feat.shap_value > 0 ? 'bg-red-500' : 'bg-green-500'}`} style={{ width: `${Math.min(Math.abs(feat.shap_value) * 20, 100)}%` }} />
                            </div>
                            <span className="text-xs font-medium text-gray-800 w-12 text-right">{feat.shap_value.toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-gray-500">No feature impact data available.</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm" aria-label="ML limitations">
        <h2 className="font-semibold text-gray-900 mb-3">How to interpret ML predictions</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm text-gray-600">
          <li>Risk scores combine Random Forest, XGBoost, Isolation Forest anomaly detection, and K-Means clustering.</li>
          <li>SHAP values explain which product features (sales, revenue, stock holding days, etc.) drive each risk score.</li>
          <li>Anomaly detection flags products with unusual patterns that may indicate data quality issues.</li>
          <li>Cluster segmentation groups similar products for targeted risk mitigation.</li>
          <li>Predictions are advisory; the shop operator makes the final purchasing decision.</li>
        </ul>
      </section>

      <section className="flex gap-3">
        <Link to="/dashboard" className="flex-1 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50">
          Return to dashboard
        </Link>
        <Link to="/inventory" className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50">
          Manage inventory
        </Link>
      </section>
    </div>
  );
}
