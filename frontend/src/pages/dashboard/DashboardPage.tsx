import { useAuthStore } from '@/store'
import { formatCurrency, getBusinessCurrency } from '../../utils/format'

/**
 * Dashboard page component (placeholder)
 */
const DashboardPage = () => {
  const { user, logout } = useAuthStore()
  const currency = getBusinessCurrency()

  return (
    <div className="min-h-screen bg-gray-100">
      <div className="container mx-auto px-4 py-8">
        <div className="card p-6 mb-6">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
              <p className="text-gray-600 mt-1">Welcome back, {user?.fullName}!</p>
            </div>
            <button onClick={logout} className="btn-secondary">
              Logout
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
          <div className="card p-6">
            <div className="text-sm font-medium text-gray-600">Total Revenue</div>
            <div className="text-2xl font-bold text-gray-900 mt-2">{formatCurrency(0, currency)}</div>
            <div className="text-sm text-green-600 mt-1">+0% from last month</div>
          </div>

          <div className="card p-6">
            <div className="text-sm font-medium text-gray-600">Total Sales</div>
            <div className="text-2xl font-bold text-gray-900 mt-2">0</div>
            <div className="text-sm text-green-600 mt-1">+0% from last month</div>
          </div>

          <div className="card p-6">
            <div className="text-sm font-medium text-gray-600">Total Customers</div>
            <div className="text-2xl font-bold text-gray-900 mt-2">0</div>
            <div className="text-sm text-blue-600 mt-1">Active customers</div>
          </div>

          <div className="card p-6">
            <div className="text-sm font-medium text-gray-600">Low Stock Items</div>
            <div className="text-2xl font-bold text-gray-900 mt-2">0</div>
            <div className="text-sm text-red-600 mt-1">Items need reorder</div>
          </div>
        </div>

        <div className="card p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Getting Started</h2>
          <div className="space-y-3">
            <p className="text-gray-600">
              The BMOS frontend is now set up with:
            </p>
            <ul className="list-disc list-inside space-y-2 text-gray-700">
              <li>React 18 + TypeScript + Vite</li>
              <li>Tailwind CSS for styling</li>
              <li>React Router for navigation</li>
              <li>Zustand for state management</li>
              <li>Axios for API calls</li>
              <li>Authentication system with JWT</li>
              <li>Protected routes</li>
              <li>Comprehensive type definitions</li>
              <li>Utility functions for formatting and validation</li>
            </ul>
            <p className="text-gray-600 mt-4">
              Next steps: Backend setup with Node.js, Express, and MySQL
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default DashboardPage
