import { z } from 'zod'

/**
 * Validation schemas for System Settings management
 */

// Get all settings schema
export const getAllSettingsSchema = z.object({
  query: z.object({
    category: z.string().optional(),
  }),
})

// Get setting by key schema
export const getSettingSchema = z.object({
  params: z.object({
    key: z.string().min(1, 'Setting key is required'),
  }),
})

// Update setting schema
export const updateSettingSchema = z.object({
  params: z.object({
    key: z.string().min(1, 'Setting key is required'),
  }),
  body: z.object({
    value: z.string().min(1, 'Setting value is required'),
  }),
})

// Bulk update settings schema
export const bulkUpdateSettingsSchema = z.object({
  body: z.object({
    settings: z.array(
      z.object({
        key: z.string().min(1, 'Setting key is required'),
        value: z.string().min(1, 'Setting value is required'),
      })
    ).min(1, 'At least one setting is required'),
  }),
})

// Reset settings schema
export const resetSettingsSchema = z.object({
  query: z.object({
    category: z.string().optional(),
  }),
})

// Export settings schema
export const exportSettingsSchema = z.object({
  query: z.object({
    category: z.string().optional(),
  }),
})

// Import settings schema
export const importSettingsSchema = z.object({
  body: z.object({
    settings: z.record(z.string(), z.string()),
  }),
})
