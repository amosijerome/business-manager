import prisma from '../config/database'
import { Prisma } from '@prisma/client'

/**
 * System Settings Service
 * Manages business-level and system-level configuration settings
 */

export interface Setting {
  key: string
  value: string
  type: string
  description?: string
}

// Default system settings with descriptions
const DEFAULT_SETTINGS: Record<string, Setting> = {
  // Business Information
  'business.name': {
    key: 'business.name',
    value: '',
    type: 'string',
    description: 'Business legal name',
  },
  'business.currency': {
    key: 'business.currency',
    value: 'USD',
    type: 'string',
    description: 'Default currency code (ISO 4217)',
  },
  'business.timezone': {
    key: 'business.timezone',
    value: 'UTC',
    type: 'string',
    description: 'Business timezone',
  },
  'business.fiscal_year_start': {
    key: 'business.fiscal_year_start',
    value: '01-01',
    type: 'string',
    description: 'Fiscal year start date (MM-DD)',
  },
  'business.date_format': {
    key: 'business.date_format',
    value: 'YYYY-MM-DD',
    type: 'string',
    description: 'Date display format',
  },
  'business.time_format': {
    key: 'business.time_format',
    value: '24h',
    type: 'string',
    description: 'Time format (12h or 24h)',
  },

  // Tax Settings
  'tax.default_rate': {
    key: 'tax.default_rate',
    value: '0',
    type: 'number',
    description: 'Default tax rate percentage',
  },
  'tax.enabled': {
    key: 'tax.enabled',
    value: 'true',
    type: 'boolean',
    description: 'Enable tax calculation',
  },
  'tax.inclusive': {
    key: 'tax.inclusive',
    value: 'false',
    type: 'boolean',
    description: 'Tax inclusive pricing',
  },

  // Email Settings
  'email.from_name': {
    key: 'email.from_name',
    value: '',
    type: 'string',
    description: 'Sender name for emails',
  },
  'email.from_address': {
    key: 'email.from_address',
    value: '',
    type: 'string',
    description: 'Sender email address',
  },
  'email.reply_to': {
    key: 'email.reply_to',
    value: '',
    type: 'string',
    description: 'Reply-to email address',
  },
  'email.notifications_enabled': {
    key: 'email.notifications_enabled',
    value: 'true',
    type: 'boolean',
    description: 'Enable email notifications',
  },

  // SMS Settings
  'sms.enabled': {
    key: 'sms.enabled',
    value: 'false',
    type: 'boolean',
    description: 'Enable SMS notifications',
  },
  'sms.provider': {
    key: 'sms.provider',
    value: 'twilio',
    type: 'string',
    description: 'SMS service provider',
  },

  // Notification Settings
  'notifications.low_stock_enabled': {
    key: 'notifications.low_stock_enabled',
    value: 'true',
    type: 'boolean',
    description: 'Enable low stock notifications',
  },
  'notifications.overdue_invoice_enabled': {
    key: 'notifications.overdue_invoice_enabled',
    value: 'true',
    type: 'boolean',
    description: 'Enable overdue invoice notifications',
  },
  'notifications.pending_approval_enabled': {
    key: 'notifications.pending_approval_enabled',
    value: 'true',
    type: 'boolean',
    description: 'Enable pending approval notifications',
  },

  // Invoice Settings
  'invoice.due_days': {
    key: 'invoice.due_days',
    value: '30',
    type: 'number',
    description: 'Default invoice due days',
  },
  'invoice.prefix': {
    key: 'invoice.prefix',
    value: 'INV',
    type: 'string',
    description: 'Invoice number prefix',
  },
  'invoice.terms': {
    key: 'invoice.terms',
    value: 'Payment due within 30 days',
    type: 'text',
    description: 'Default invoice terms',
  },
  'invoice.notes': {
    key: 'invoice.notes',
    value: 'Thank you for your business!',
    type: 'text',
    description: 'Default invoice notes',
  },
  'invoice.late_fee_enabled': {
    key: 'invoice.late_fee_enabled',
    value: 'false',
    type: 'boolean',
    description: 'Enable late payment fees',
  },
  'invoice.late_fee_percentage': {
    key: 'invoice.late_fee_percentage',
    value: '0',
    type: 'number',
    description: 'Late payment fee percentage',
  },

  // Payment Settings
  'payment.methods_enabled': {
    key: 'payment.methods_enabled',
    value: 'cash,bank,card,mobile_money',
    type: 'string',
    description: 'Enabled payment methods (comma-separated)',
  },
  'payment.default_method': {
    key: 'payment.default_method',
    value: 'cash',
    type: 'string',
    description: 'Default payment method',
  },

  // Inventory Settings
  'inventory.low_stock_threshold': {
    key: 'inventory.low_stock_threshold',
    value: '10',
    type: 'number',
    description: 'Global low stock threshold',
  },
  'inventory.auto_reorder_enabled': {
    key: 'inventory.auto_reorder_enabled',
    value: 'false',
    type: 'boolean',
    description: 'Enable automatic reordering',
  },
  'inventory.negative_stock_allowed': {
    key: 'inventory.negative_stock_allowed',
    value: 'false',
    type: 'boolean',
    description: 'Allow negative inventory',
  },

  // Purchase Order Settings
  'purchase.auto_numbering': {
    key: 'purchase.auto_numbering',
    value: 'true',
    type: 'boolean',
    description: 'Auto-generate PO numbers',
  },
  'purchase.approval_required': {
    key: 'purchase.approval_required',
    value: 'false',
    type: 'boolean',
    description: 'Require PO approval',
  },

  // Sales Settings
  'sales.discount_enabled': {
    key: 'sales.discount_enabled',
    value: 'true',
    type: 'boolean',
    description: 'Allow sales discounts',
  },
  'sales.max_discount_percentage': {
    key: 'sales.max_discount_percentage',
    value: '100',
    type: 'number',
    description: 'Maximum discount percentage',
  },

  // Expense Settings
  'expense.approval_required': {
    key: 'expense.approval_required',
    value: 'true',
    type: 'boolean',
    description: 'Require expense approval',
  },
  'expense.approval_amount_limit': {
    key: 'expense.approval_amount_limit',
    value: '1000',
    type: 'number',
    description: 'Approval required above this amount',
  },
  'expense.receipt_required': {
    key: 'expense.receipt_required',
    value: 'true',
    type: 'boolean',
    description: 'Require receipt attachment',
  },

  // HR Settings
  'hr.working_hours_per_day': {
    key: 'hr.working_hours_per_day',
    value: '8',
    type: 'number',
    description: 'Standard working hours per day',
  },
  'hr.annual_leave_days': {
    key: 'hr.annual_leave_days',
    value: '21',
    type: 'number',
    description: 'Default annual leave days',
  },
  'hr.sick_leave_days': {
    key: 'hr.sick_leave_days',
    value: '10',
    type: 'number',
    description: 'Default sick leave days',
  },

  // Security Settings
  'security.session_timeout': {
    key: 'security.session_timeout',
    value: '3600',
    type: 'number',
    description: 'Session timeout in seconds',
  },
  'security.password_min_length': {
    key: 'security.password_min_length',
    value: '8',
    type: 'number',
    description: 'Minimum password length',
  },
  'security.password_require_uppercase': {
    key: 'security.password_require_uppercase',
    value: 'true',
    type: 'boolean',
    description: 'Require uppercase in password',
  },
  'security.password_require_number': {
    key: 'security.password_require_number',
    value: 'true',
    type: 'boolean',
    description: 'Require number in password',
  },
  'security.two_factor_enabled': {
    key: 'security.two_factor_enabled',
    value: 'false',
    type: 'boolean',
    description: 'Enable two-factor authentication',
  },

  // Backup Settings
  'backup.enabled': {
    key: 'backup.enabled',
    value: 'true',
    type: 'boolean',
    description: 'Enable automatic backups',
  },
  'backup.frequency': {
    key: 'backup.frequency',
    value: 'daily',
    type: 'string',
    description: 'Backup frequency (daily, weekly, monthly)',
  },
  'backup.retention_days': {
    key: 'backup.retention_days',
    value: '30',
    type: 'number',
    description: 'Backup retention period in days',
  },

  // Report Settings
  'report.default_format': {
    key: 'report.default_format',
    value: 'pdf',
    type: 'string',
    description: 'Default report export format',
  },
  'report.show_logo': {
    key: 'report.show_logo',
    value: 'true',
    type: 'boolean',
    description: 'Show business logo in reports',
  },

  // Subscription / licensing settings
  'subscription.enabled': {
    key: 'subscription.enabled',
    value: 'true',
    type: 'boolean',
    description: 'Require active monthly subscription to continue using BMOS',
  },
  'subscription.amount_tsh': {
    key: 'subscription.amount_tsh',
    value: '10000',
    type: 'number',
    description: 'Monthly BMOS subscription amount in Tanzanian shillings',
  },
  'subscription.currency': {
    key: 'subscription.currency',
    value: 'TZS',
    type: 'string',
    description: 'Subscription currency code',
  },
  'subscription.billing_day': {
    key: 'subscription.billing_day',
    value: '1',
    type: 'number',
    description: 'Day of month when subscription renews',
  },
  'subscription.mpesa_number': {
    key: 'subscription.mpesa_number',
    value: '0750701249',
    type: 'string',
    description: 'MPESA number for monthly BMOS subscription payments',
  },
  'subscription.mpesa_name': {
    key: 'subscription.mpesa_name',
    value: 'JEROME AMOSI BALASHINGWA',
    type: 'string',
    description: 'MPESA account holder name for monthly BMOS subscription payments',
  },
  'subscription.last_paid_at': {
    key: 'subscription.last_paid_at',
    value: '',
    type: 'string',
    description: 'ISO date of the last successful monthly subscription payment',
  },
  'subscription.payment_status': {
    key: 'subscription.payment_status',
    value: 'active',
    type: 'string',
    description: 'Current payment status for the monthly BMOS subscription',
  },
  'subscription.payment_reference': {
    key: 'subscription.payment_reference',
    value: '',
    type: 'string',
    description: 'Latest MPESA payment reference or confirmation code',
  },
  'subscription.renewal_notice_days': {
    key: 'subscription.renewal_notice_days',
    value: '3',
    type: 'number',
    description: 'Days before renewal to show a reminder notice',
  },

  // System Settings
  'system.maintenance_mode': {
    key: 'system.maintenance_mode',
    value: 'false',
    type: 'boolean',
    description: 'Enable maintenance mode',
  },
  'system.debug_mode': {
    key: 'system.debug_mode',
    value: 'false',
    type: 'boolean',
    description: 'Enable debug mode',
  },
}

/**
 * Get all settings for a business
 */
export async function getAllSettings(businessId: number, category?: string) {
  // Get all settings from database
  const dbSettings = await prisma.systemSetting.findMany({
    where: {
      businessId,
      ...(category && { key: { startsWith: `${category}.` } }),
    },
  })

  // Create a map of database settings
  const settingsMap = new Map(dbSettings.map((s) => [s.key, s]))

  // Merge with defaults
  const allSettings: any[] = []

  for (const [key, defaultSetting] of Object.entries(DEFAULT_SETTINGS)) {
    // Filter by category if specified
    if (category && !key.startsWith(`${category}.`)) {
      continue
    }

    const dbSetting = settingsMap.get(key)

    allSettings.push({
      key,
      value: dbSetting?.value ?? defaultSetting.value,
      type: dbSetting?.type ?? defaultSetting.type,
      description: dbSetting?.description ?? defaultSetting.description,
      updatedAt: dbSetting?.updatedAt,
    })
  }

  // Group by category
  const grouped: Record<string, any[]> = {}
  for (const setting of allSettings) {
    const cat = setting.key.split('.')[0]
    if (!grouped[cat]) {
      grouped[cat] = []
    }
    grouped[cat].push(setting)
  }

  return grouped
}

/**
 * Get a specific setting by key
 */
export async function getSettingByKey(businessId: number, key: string) {
  // Check if key exists in defaults
  if (!DEFAULT_SETTINGS[key]) {
    throw new Error('Invalid setting key')
  }

  // Try to get from database
  const setting = await prisma.systemSetting.findFirst({
    where: {
      businessId,
      key,
    },
  })

  // Return database value or default
  if (setting) {
    return {
      key: setting.key,
      value: setting.value,
      type: setting.type,
      description: setting.description,
      updatedAt: setting.updatedAt,
    }
  }

  return DEFAULT_SETTINGS[key]
}

/**
 * Update a setting
 */
export async function updateSetting(
  businessId: number,
  key: string,
  value: string,
  userId: number
) {
  // Check if key exists in defaults
  if (!DEFAULT_SETTINGS[key]) {
    throw new Error('Invalid setting key')
  }
  if (key.startsWith('subscription.')) {
    throw new Error('Subscription settings can only be changed through the subscription verification workflow')
  }

  // Upsert setting
  const setting = await prisma.systemSetting.upsert({
    where: {
      businessId_key: {
        businessId,
        key,
      },
    },
    create: {
      businessId,
      key,
      value,
      type: DEFAULT_SETTINGS[key].type,
      description: DEFAULT_SETTINGS[key].description,
      updatedBy: userId,
    },
    update: {
      value,
      updatedBy: userId,
    },
  })

  return {
    key: setting.key,
    value: setting.value,
    type: setting.type,
    description: setting.description,
    updatedAt: setting.updatedAt,
  }
}

/**
 * Bulk update settings
 */
export async function bulkUpdateSettings(
  businessId: number,
  settings: Array<{ key: string; value: string }>,
  userId: number
) {
  const updated: any[] = []
  const errors: any[] = []

  for (const { key, value } of settings) {
    try {
      const result = await updateSetting(businessId, key, value, userId)
      updated.push(result)
    } catch (error: any) {
      errors.push({
        key,
        error: error.message,
      })
    }
  }

  return {
    updated: updated.length,
    failed: errors.length,
    errors,
  }
}

/**
 * Reset settings to defaults
 */
export async function resetSettings(businessId: number, category?: string) {
  const where: any = { businessId, NOT: { key: { startsWith: 'subscription.' } } }

  if (category) {
    where.key = { startsWith: `${category}.` }
  }

  // Delete settings from database (will fall back to defaults)
  const result = await prisma.systemSetting.deleteMany({ where })

  return {
    message: `Reset ${result.count} setting(s) to defaults`,
    count: result.count,
  }
}

/**
 * Export settings as JSON
 */
export async function exportSettings(businessId: number, category?: string) {
  const settings = await getAllSettings(businessId, category)

  // Flatten grouped settings
  const flattened: Record<string, string> = {}
  for (const cat in settings) {
    for (const setting of settings[cat]) {
      flattened[setting.key] = setting.value
    }
  }

  return flattened
}

/**
 * Import settings from JSON
 */
export async function importSettings(
  businessId: number,
  settings: Record<string, string>,
  userId: number
) {
  const settingsArray = Object.entries(settings).map(([key, value]) => ({
    key,
    value,
  }))

  return bulkUpdateSettings(businessId, settingsArray, userId)
}

export async function submitBusinessSubscriptionPayment(
  businessId: number,
  reference: string,
  userId: number,
) {
  const normalizedReference = reference.trim()
  const settingData = [
    { key: 'subscription.payment_reference', value: normalizedReference },
    { key: 'subscription.payment_status', value: 'pending' },
  ]

  await prisma.$transaction(async (tx) => {
    for (const { key, value } of settingData) {
      const definition = DEFAULT_SETTINGS[key]
      await tx.systemSetting.upsert({
        where: { businessId_key: { businessId, key } },
        create: {
          businessId,
          key,
          value,
          type: definition.type,
          description: definition.description,
          updatedBy: userId,
        },
        update: { value, updatedBy: userId },
      })
    }
  })
}

export async function getPendingBusinessSubscriptionPayments() {
  const pending = await prisma.systemSetting.findMany({
    where: { key: 'subscription.payment_status', value: 'pending', businessId: { not: null } },
    include: { business: { select: { id: true, name: true, email: true, phone: true } } },
    orderBy: { updatedAt: 'asc' },
  })

  const result = await Promise.all(pending.map(async (payment) => {
    if (payment.businessId === null || !payment.business) {
      throw new Error('Pending subscription payment is not associated with a business')
    }
    const reference = await prisma.systemSetting.findUnique({
      where: { businessId_key: { businessId: payment.businessId, key: 'subscription.payment_reference' } },
      select: { value: true },
    })
    return {
      business: payment.business,
      reference: reference?.value ?? '',
      submittedAt: payment.updatedAt,
    }
  }))
  return result
}

export async function verifyBusinessSubscriptionPayment(
  businessId: number,
  reference: string,
  approved: boolean,
  userId: number,
) {
  await prisma.$transaction(async (tx) => {
    const [currentReference, currentStatus] = await Promise.all([
      tx.systemSetting.findUnique({
        where: { businessId_key: { businessId, key: 'subscription.payment_reference' } },
        select: { value: true },
      }),
      tx.systemSetting.findUnique({
        where: { businessId_key: { businessId, key: 'subscription.payment_status' } },
        select: { value: true },
      }),
    ])
    if (!currentReference || currentReference.value !== reference.trim() || currentStatus?.value !== 'pending') {
      throw new Error('No matching pending subscription payment was found')
    }

    const values = [
      { key: 'subscription.payment_status', value: approved ? 'active' : 'expired' },
      ...(approved ? [{ key: 'subscription.last_paid_at', value: new Date().toISOString() }] : []),
    ]
    for (const { key, value } of values) {
      const definition = DEFAULT_SETTINGS[key]
      await tx.systemSetting.upsert({
        where: { businessId_key: { businessId, key } },
        create: {
          businessId,
          key,
          value,
          type: definition.type,
          description: definition.description,
          updatedBy: userId,
        },
        update: { value, updatedBy: userId },
      })
    }
  })
}

/**
 * Get setting value by key (helper function)
 */
export async function getSettingValue(
  businessId: number,
  key: string,
  defaultValue?: string
): Promise<string> {
  try {
    const setting = await getSettingByKey(businessId, key)
    return setting.value
  } catch (error) {
    return defaultValue || ''
  }
}

/**
 * Get boolean setting value
 */
export async function getBooleanSetting(
  businessId: number,
  key: string,
  defaultValue: boolean = false
): Promise<boolean> {
  const value = await getSettingValue(businessId, key, defaultValue.toString())
  return value === 'true' || value === '1'
}

/**
 * Get number setting value
 */
export async function getNumberSetting(
  businessId: number,
  key: string,
  defaultValue: number = 0
): Promise<number> {
  const value = await getSettingValue(businessId, key, defaultValue.toString())
  return parseFloat(value) || defaultValue
}

export interface BusinessSubscriptionStatus {
  enabled: boolean
  amount: number
  currency: string
  billingDay: number
  mpesaNumber: string
  mpesaName: string
  lastPaidAt: string | null
  paymentStatus: 'active' | 'pending' | 'expired'
  paymentReference: string | null
  nextDueDate: string | null
  isActive: boolean
  trialTransactionUsed: boolean
  trialTransactionAvailable: boolean
  status: 'active' | 'trial' | 'expired' | 'pending'
  message: string
}

/**
 * Get the business subscription status used to enforce monthly BMOS access
 */
export async function getBusinessSubscriptionStatus(
  businessId: number
): Promise<BusinessSubscriptionStatus> {
  const enabled = await getBooleanSetting(businessId, 'subscription.enabled', true)
  const amount = await getNumberSetting(businessId, 'subscription.amount_tsh', 10000)
  const currency = await getSettingValue(businessId, 'subscription.currency', 'TZS')
  const billingDay = await getNumberSetting(businessId, 'subscription.billing_day', 1)
  const mpesaNumber = await getSettingValue(
    businessId,
    'subscription.mpesa_number',
    '0750701249'
  )
  const mpesaName = await getSettingValue(
    businessId,
    'subscription.mpesa_name',
    'JEROME AMOSI BALASHINGWA'
  )
  const lastPaidAt = await getSettingValue(businessId, 'subscription.last_paid_at', '')
  const paymentStatus = await getSettingValue(
    businessId,
    'subscription.payment_status',
    'active'
  )
  const paymentReference = await getSettingValue(
    businessId,
    'subscription.payment_reference',
    ''
  )
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { trialTransactionUsed: true },
  })
  if (!business) throw new Error('Business not found')

  const normalizedLastPaidAt = lastPaidAt ? new Date(lastPaidAt) : null
  const nextDueDate = normalizedLastPaidAt && !Number.isNaN(normalizedLastPaidAt.getTime())
    ? new Date(
        normalizedLastPaidAt.getFullYear(),
        normalizedLastPaidAt.getMonth() + 1,
        Math.min(Math.max(1, billingDay), 28),
      )
    : null
  const subscriptionPaid = paymentStatus === 'active'
    && normalizedLastPaidAt !== null
    && nextDueDate !== null
    && new Date() < nextDueDate
  const trialTransactionAvailable = !business.trialTransactionUsed
  const derivedStatus: BusinessSubscriptionStatus['status'] = !enabled || subscriptionPaid
    ? 'active'
    : trialTransactionAvailable
      ? 'trial'
      : paymentStatus === 'pending'
        ? 'pending'
        : 'expired'

  const normalizedPaymentStatus: BusinessSubscriptionStatus['paymentStatus'] =
    paymentStatus === 'pending' || paymentStatus === 'expired'
      ? paymentStatus
      : !subscriptionPaid && !trialTransactionAvailable
        ? 'expired'
        : 'active'

  return {
    enabled,
    amount,
    currency,
    billingDay,
    mpesaNumber,
    mpesaName,
    lastPaidAt: lastPaidAt || null,
    paymentStatus: normalizedPaymentStatus,
    paymentReference: paymentReference || null,
    nextDueDate: nextDueDate?.toISOString() ?? null,
    trialTransactionUsed: business.trialTransactionUsed,
    trialTransactionAvailable,
    isActive: derivedStatus === 'active' || derivedStatus === 'trial',
    status: derivedStatus,
    message: enabled
      ? derivedStatus === 'trial'
        ? `Your free trial includes one transaction. A BMOS subscription of ${amount} ${currency} via MPESA to ${mpesaNumber} under ${mpesaName} is required before your next transaction.`
        : derivedStatus === 'expired'
        ? `Monthly subscription payment of ${amount} ${currency} is required via MPESA to ${mpesaNumber} under ${mpesaName}. Please pay before the system can continue.`
        : derivedStatus === 'pending'
          ? `Payment is pending confirmation. Send or confirm the MPESA payment reference and allow the system to continue once approved.`
          : `Subscription is active. Pay ${amount} ${currency} via MPESA to ${mpesaNumber} in the name of ${mpesaName} on or before the ${billingDay}${billingDay === 1 ? 'st' : billingDay === 2 ? 'nd' : billingDay === 3 ? 'rd' : 'th'} day of each month to keep BMOS operational.`
      : 'Subscription enforcement is disabled for this business.',
  }
}

export async function ensureBusinessHasActiveSubscription(businessId: number) {
  return getBusinessSubscriptionStatus(businessId)
}

export async function assertBusinessCanCreateTransaction(
  tx: Prisma.TransactionClient,
  businessId: number,
) {
  const business = await tx.business.findUnique({
    where: { id: businessId },
    select: { trialTransactionUsed: true },
  })
  if (!business) throw new Error('Business not found')

  const settings = await tx.systemSetting.findMany({
    where: {
      businessId,
      key: {
        in: [
          'subscription.enabled',
          'subscription.payment_status',
          'subscription.last_paid_at',
          'subscription.billing_day',
        ],
      },
    },
    select: { key: true, value: true },
  })
  const values = new Map(settings.map((setting) => [setting.key, setting.value]))
  if (values.get('subscription.enabled') === 'false') return

  const lastPaidAtValue = values.get('subscription.last_paid_at')
  const lastPaidAt = lastPaidAtValue ? new Date(lastPaidAtValue) : null
  const billingDay = Math.min(Math.max(Number(values.get('subscription.billing_day') || 1), 1), 28)
  const nextDueDate = lastPaidAt && !Number.isNaN(lastPaidAt.getTime())
    ? new Date(lastPaidAt.getFullYear(), lastPaidAt.getMonth() + 1, billingDay)
    : null
  const isPaid = values.get('subscription.payment_status') === 'active'
    && nextDueDate !== null
    && new Date() < nextDueDate
  if (isPaid) return

  const claim = await tx.business.updateMany({
    where: { id: businessId, trialTransactionUsed: false },
    data: { trialTransactionUsed: true },
  })
  if (claim.count === 1) return

  throw new Error(
    values.get('subscription.payment_status') === 'pending'
      ? 'Your free trial transaction has been used. BMOS payment is awaiting verification before you can record another transaction.'
      : 'Your free trial transaction has been used. A paid BMOS monthly subscription is required before you can record another transaction.',
  )
}

/**
 * Get available setting categories
 */
export function getCategories() {
  const categories = new Set<string>()

  for (const key in DEFAULT_SETTINGS) {
    const category = key.split('.')[0]
    categories.add(category)
  }

  return Array.from(categories).sort()
}

/**
 * Get setting schema (all available keys with descriptions)
 */
export function getSettingSchema() {
  return DEFAULT_SETTINGS
}
