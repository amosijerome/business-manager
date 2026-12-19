import { useState, useEffect, useCallback } from 'react'

interface UseApiOptions<T> {
  initialData?: T
  onSuccess?: (data: T) => void
  onError?: (error: Error) => void
}

interface UseApiReturn<T> {
  data: T | null
  error: Error | null
  isLoading: boolean
  refetch: () => Promise<void>
}

type ApiFunctionResult<T> = T | { data: T };

function isApiEnvelope<T>(response: ApiFunctionResult<T>): response is { data: T } {
  return typeof response === 'object' && response !== null && 'data' in response;
}

function getApiResult<T>(response: ApiFunctionResult<T>): T {
  if (isApiEnvelope(response) && response.data) return response.data;
  return response as T;
}

/**
 * Custom hook for API calls with loading and error states
 */
export function useApi<T>(
  apiFunction: () => Promise<ApiFunctionResult<T>>,
  options: UseApiOptions<T> = {}
): UseApiReturn<T> {
  const { initialData = null, onSuccess, onError } = options

  const [data, setData] = useState<T | null>(initialData)
  const [error, setError] = useState<Error | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  const fetchData = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    try {
      const response = await apiFunction()
      const result = getApiResult(response)
      setData(result)
      onSuccess?.(result)
    } catch (err) {
      const error = err instanceof Error ? err : new Error('The API request failed.')
      setError(error)
      onError?.(error)
    } finally {
      setIsLoading(false)
    }
  }, [apiFunction, onSuccess, onError])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  return { data, error, isLoading, refetch: fetchData }
}
