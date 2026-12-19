import { create } from 'zustand'
import type { AuthUser, BusinessSubscriptionStatus } from '@/types'
import { authStorage } from '@/utils/storage'

interface AuthState {
  user: AuthUser | null
  subscription: BusinessSubscriptionStatus | null
  isAuthenticated: boolean
  isLoading: boolean
  setUser: (user: AuthUser | null) => void
  setSubscription: (subscription: BusinessSubscriptionStatus | null) => void
  setLoading: (isLoading: boolean) => void
  login: (user: AuthUser, accessToken: string, refreshToken: string, subscription?: BusinessSubscriptionStatus | null) => void
  logout: () => void
  hasPermission: (permission: string) => boolean
  hasAnyPermission: (permissions: string[]) => boolean
  hasActiveSubscription: () => boolean
}

/**
 * Authentication store using Zustand
 */
export const useAuthStore = create<AuthState>((set, get) => ({
  user: authStorage.getUser<AuthUser>(),
  subscription: authStorage.getSubscription<BusinessSubscriptionStatus>() ?? null,
  isAuthenticated: !!authStorage.getAccessToken(),
  isLoading: false,

  setUser: (user) => set({ user, isAuthenticated: !!user }),

  setSubscription: (subscription) => {
    if (subscription) {
      authStorage.setSubscription(subscription)
    } else {
      authStorage.clearSubscription()
    }
    set({ subscription })
  },

  setLoading: (isLoading) => set({ isLoading }),

  login: (user, accessToken, refreshToken, subscription) => {
    authStorage.setUser(user)
    authStorage.setAccessToken(accessToken)
    authStorage.setRefreshToken(refreshToken)
    if (subscription) {
      authStorage.setSubscription(subscription)
    }
    set({ user, subscription: subscription ?? null, isAuthenticated: true })
  },

  logout: () => {
    authStorage.clearAuth()
    set({ user: null, subscription: null, isAuthenticated: false })
  },

  hasPermission: (permission) => {
    const { user } = get()
    if (!user) return false
    return user.permissions.includes(permission)
  },

  hasAnyPermission: (permissions) => {
    const { user } = get()
    if (!user) return false
    return permissions.some((permission) => user.permissions.includes(permission))
  },

  hasActiveSubscription: () => {
    const { subscription } = get()
    return !subscription || subscription.enabled === false || subscription.isActive
  },
}))
