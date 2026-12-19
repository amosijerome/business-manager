import { createPaymentSchema } from './payment.validator'

describe('createPaymentSchema', () => {
  const validPayment = {
    businessId: 1,
    branchId: 1,
    customerId: 4,
    amount: 25.5,
    paymentMethod: 'card',
    paymentDate: '2026-11-11',
  };

  it('accepts UI-supported card payments and date-only values', () => {
    expect(createPaymentSchema.safeParse({ body: validPayment }).success).toBe(true);
  });

  it('accepts a payment linked to an invoice instead of a customer', () => {
    const { customerId: _customerId, ...payment } = validPayment;
    expect(createPaymentSchema.safeParse({ body: { ...payment, invoiceId: 12 } }).success).toBe(true);
  });

  it('rejects payments that are not linked to a customer or invoice', () => {
    const { customerId: _customerId, ...payment } = validPayment;
    expect(createPaymentSchema.safeParse({ body: payment }).success).toBe(false);
  });

  it('rejects impossible calendar dates', () => {
    expect(createPaymentSchema.safeParse({
      body: { ...validPayment, paymentDate: '2026-02-31' },
    }).success).toBe(false);
  });
});