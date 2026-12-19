import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, CreditCard, Landmark, ShieldCheck } from 'lucide-react';
import { settingsService } from '@/services';
import { useAuthStore } from '../store/authStore';
import type { PendingSubscriptionPayment } from '../services/settings.service';

export function Subscriptions() {
  const initialSubscription = useAuthStore((state) => state.subscription);
  const user = useAuthStore((state) => state.user);
  const isPlatformAdmin = user?.roles?.some((role) => role.name === 'super_admin') ?? false;
  const [subscription, setSubscription] = useState(initialSubscription);
  const [reference, setReference] = useState(initialSubscription?.paymentReference ?? '');
  const [pending, setPending] = useState(initialSubscription?.status === 'pending');
  const [pendingPayments, setPendingPayments] = useState<PendingSubscriptionPayment[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadPendingPayments = useCallback(async () => {
    try {
      setPendingPayments(await settingsService.getPendingSubscriptionPayments());
    } catch {
      setError('Unable to load payment references for verification.');
    }
  }, []);

  const loadSubscriptionStatus = useCallback(async () => {
    try {
      const current = await settingsService.getSubscriptionStatus();
      setSubscription(current);
      setReference(current.paymentReference ?? '');
      setPending(current.status === 'pending');
    } catch {
      setError('Unable to load subscription status.');
    }
  }, []);

  useEffect(() => {
    void loadSubscriptionStatus();
  }, [loadSubscriptionStatus]);

  useEffect(() => {
    if (isPlatformAdmin) void loadPendingPayments();
  }, [isPlatformAdmin, loadPendingPayments]);

  const status = pending
    ? { label: 'Pending confirmation', color: 'text-amber-700 bg-amber-100 border-amber-200' }
    : subscription?.status === 'expired'
      ? { label: 'Payment required', color: 'text-red-700 bg-red-100 border-red-200' }
      : subscription?.status === 'trial'
        ? { label: subscription.trialTransactionUsed ? 'Trial used' : 'One free transaction available', color: 'text-indigo-700 bg-indigo-100 border-indigo-200' }
        : { label: 'Active', color: 'text-emerald-700 bg-emerald-100 border-emerald-200' };

  const submitPayment = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await settingsService.submitSubscriptionPayment(reference);
      setPending(true);
      await loadSubscriptionStatus();
      setNotice('Your MPESA reference has been submitted. BMOS access will continue after an administrator verifies the payment.');
    } catch {
      setError('Unable to submit the payment reference. Please check it and try again.');
    } finally {
      setSaving(false);
    }
  };

  const verifyPayment = async (payment: PendingSubscriptionPayment, approved: boolean) => {
    setSaving(true);
    setError('');
    try {
      await settingsService.verifySubscriptionPayment(payment.business.id, payment.reference, approved);
      setPendingPayments((current) => current.filter((item) => item.business.id !== payment.business.id));
      if (payment.business.id === user?.businessId) await loadSubscriptionStatus();
      setNotice(approved
        ? `Payment for ${payment.business.name} approved.`
        : `Payment for ${payment.business.name} rejected.`);
    } catch {
      setError(`Unable to ${approved ? 'approve' : 'reject'} the payment for ${payment.business.name}.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-indigo-600">Billing</p>
        <h1 className="mt-2 text-2xl font-bold text-gray-900">BMOS Subscription</h1>
        <p className="mt-1 text-sm text-gray-600">The first business transaction is free. A verified monthly subscription is required before the next transaction.</p>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Access status</p>
          <div className={`mt-3 inline-flex rounded-full border px-2.5 py-1 text-sm font-medium ${status.color}`}>{status.label}</div>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">Monthly fee</p>
          <p className="mt-3 text-2xl font-bold text-amber-900">TSh {subscription?.amount ?? 10000}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Next due</p>
          <p className="mt-3 text-xl font-bold text-emerald-900">
            {subscription?.nextDueDate
              ? new Date(subscription.nextDueDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
              : 'After payment approval'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <Landmark className="h-5 w-5 text-amber-600" />
            <h2 className="text-lg font-semibold text-slate-900">Pay by MPESA</h2>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">Account holder</p>
            <p className="mt-2 text-lg font-bold text-amber-900">{subscription?.mpesaName ?? 'JEROME AMOSI BALASHINGWA'}</p>
            <p className="mt-2 text-sm text-amber-800">Number: {subscription?.mpesaNumber ?? '0750701249'}</p>
            <p className="mt-2 text-sm text-amber-800">Amount: TSh {subscription?.amount ?? 10000} each month</p>
          </div>
          <form onSubmit={(event) => void submitPayment(event)} className="space-y-3">
            <label htmlFor="subscription-reference" className="block text-sm font-medium text-slate-700">MPESA transaction reference</label>
            <input id="subscription-reference" value={reference} onChange={(event) => setReference(event.target.value)} required minLength={4} maxLength={100}
              disabled={pending} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              placeholder="Enter the reference from your MPESA message" />
            <button type="submit" disabled={saving || pending}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-70">
              {saving ? 'Submitting...' : pending ? 'Awaiting verification' : 'Submit payment reference'}
            </button>
          </form>
        </div>

        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <CreditCard className="h-5 w-5 text-indigo-600" />
            <h2 className="text-lg font-semibold text-slate-900">Subscription rules</h2>
          </div>
          <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-4">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
            <p className="text-sm text-slate-700">Business setup and system access are available before payment. You can explore BMOS and complete one transaction; a second transaction requires a verified subscription.</p>
          </div>
          <div className="flex items-start gap-3 rounded-xl bg-amber-50 p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <p className="text-sm text-amber-900">Submitting a reference does not confirm payment. An authorized BMOS administrator must verify it before the subscription becomes active.</p>
          </div>
          <div className="flex items-start gap-3 rounded-xl bg-emerald-50 p-4">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <p className="text-sm text-emerald-900">Renew every month on the 1st to keep transaction processing available without interruption.</p>
          </div>
        </div>
      </div>

      {isPlatformAdmin && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Payment references to verify</h2>
            <button type="button" onClick={() => void loadPendingPayments()} className="text-sm font-medium text-indigo-600 hover:text-indigo-800">
              Refresh
            </button>
          </div>
          {pendingPayments.length === 0 ? (
            <p className="text-sm text-slate-600">There are no pending subscription payments.</p>
          ) : pendingPayments.map((payment) => (
            <div key={payment.business.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="font-semibold text-slate-900">{payment.business.name}</p>
                <p className="text-sm text-slate-600">MPESA reference: {payment.reference}</p>
                <p className="text-xs text-slate-500">Submitted {new Date(payment.submittedAt).toLocaleString()}</p>
              </div>
              <div className="flex gap-2">
                <button type="button" disabled={saving} onClick={() => void verifyPayment(payment, false)}
                  className="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60">
                  Reject
                </button>
                <button type="button" disabled={saving} onClick={() => void verifyPayment(payment, true)}
                  className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60">
                  Approve payment
                </button>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
