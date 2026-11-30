'use client';

import { useState, useCallback, useRef } from 'react';

interface ApiState<T> {
  data: T | null;
  error: string | null;
  isLoading: boolean;
}

/**
 * Hook for managing API call states
 * Provides loading, error, and data state with automatic cleanup
 */
export function useApi<T>() {
  const [state, setState] = useState<ApiState<T>>({
    data: null,
    error: null,
    isLoading: false,
  });

  const abortRef = useRef<AbortController | null>(null);

  const execute = useCallback(async (apiCall: () => Promise<T>): Promise<T | null> => {
    // Cancel any previous pending request
    abortRef.current?.abort();
    abortRef.current = new AbortController();

    setState({ data: null, error: null, isLoading: true });

    try {
      const data = await apiCall();
      setState({ data, error: null, isLoading: false });
      return data;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'An unexpected error occurred';
      setState({ data: null, error: message, isLoading: false });
      return null;
    }
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setState({ data: null, error: null, isLoading: false });
  }, []);

  const setData = useCallback((data: T) => {
    setState((prev) => ({ ...prev, data }));
  }, []);

  return { ...state, execute, reset, setData };
}
