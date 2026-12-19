/**
 * Local storage utility functions
 */

const STORAGE_KEYS = {
  ACCESS_TOKEN: 'bmos_access_token',
  REFRESH_TOKEN: 'bmos_refresh_token',
  USER: 'bmos_user',
  SUBSCRIPTION: 'bmos_subscription',
  THEME: 'bmos_theme',
} as const

/**
 * Set item in local storage
 */
export const setStorageItem = (key: string, value: unknown): void => {
  try {
    const serializedValue = JSON.stringify(value)
    if (serializedValue === undefined) {
      throw new TypeError('Storage values must be JSON serializable.')
    }
    localStorage.setItem(key, serializedValue)
  } catch (error) {
    console.error('Error setting storage item:', error)
  }
}

/**
 * Get item from local storage
 */
export const getStorageItem = <T>(key: string): T | null => {
  try {
    const item = localStorage.getItem(key)
    return item ? JSON.parse(item) : null
  } catch (error) {
    console.error('Error getting storage item:', error)
    return null
  }
}

/**
 * Remove item from local storage
 */
export const removeStorageItem = (key: string): void => {
  try {
    localStorage.removeItem(key)
  } catch (error) {
    console.error('Error removing storage item:', error)
  }
}

/**
 * Clear all storage
 */
export const clearStorage = (): void => {
  try {
    localStorage.clear()
  } catch (error) {
    console.error('Error clearing storage:', error)
  }
}

/**
 * Auth token storage
 */
export const authStorage = {
  setAccessToken: (token: string) => setStorageItem(STORAGE_KEYS.ACCESS_TOKEN, token),
  getAccessToken: () => getStorageItem<string>(STORAGE_KEYS.ACCESS_TOKEN),
  setRefreshToken: (token: string) => setStorageItem(STORAGE_KEYS.REFRESH_TOKEN, token),
  getRefreshToken: () => getStorageItem<string>(STORAGE_KEYS.REFRESH_TOKEN),
  setUser: <T>(user: T) => setStorageItem(STORAGE_KEYS.USER, user),
  getUser: <T>() => getStorageItem<T>(STORAGE_KEYS.USER),
  setSubscription: <T>(subscription: T) => setStorageItem(STORAGE_KEYS.SUBSCRIPTION, subscription),
  getSubscription: <T>() => getStorageItem<T>(STORAGE_KEYS.SUBSCRIPTION),
  clearSubscription: () => removeStorageItem(STORAGE_KEYS.SUBSCRIPTION),
  clearAuth: () => {
    removeStorageItem(STORAGE_KEYS.ACCESS_TOKEN)
    removeStorageItem(STORAGE_KEYS.REFRESH_TOKEN)
    removeStorageItem(STORAGE_KEYS.USER)
    removeStorageItem(STORAGE_KEYS.SUBSCRIPTION)
  },
}

/**
 * Theme storage
 */
export const themeStorage = {
  setTheme: (theme: 'light' | 'dark') => setStorageItem(STORAGE_KEYS.THEME, theme),
  getTheme: () => getStorageItem<'light' | 'dark'>(STORAGE_KEYS.THEME) || 'light',
}
