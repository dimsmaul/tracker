import { keepPreviousData, MutationCache, QueryCache, QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, get, type Options, type Session } from './api'

function onError(error: unknown) {
  if (error instanceof ApiError && error.code === 'unauthenticated') {
    client.setQueryData<Session>(['session'], (session) => session && { ...session, admin: null })
    client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'session' })
  }
}

export const client: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: (count, error) => count < 1 && error instanceof ApiError && error.status >= 500,
    },
  },
})

export function useApi<T>(path: string, gcTime?: number, poll?: (data: T | undefined) => number | false, keep?: boolean) {
  return useQuery<T>({
    queryKey: [path],
    queryFn: () => get<T>(path),
    gcTime,
    placeholderData: keep ? keepPreviousData : undefined,
    refetchInterval: poll && ((query) => poll(query.state.data)),
  })
}

export function useOptions() {
  return useApi<Options>('/api/options')
}

export function useToolName() {
  const { data } = useOptions()
  return (id: string) => data?.tools.find((tool) => tool.id === id)?.name ?? id
}

export function useSave<V = void>(save: (value: V) => Promise<unknown>, done?: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: save,
    gcTime: 0,
    onSuccess: async () => {
      done?.()
      await queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'session' })
    },
  })
}
