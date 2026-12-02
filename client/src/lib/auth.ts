import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PublicUser } from '@felah/shared';
import { api } from './api';

export function useMe() {
  const q = useQuery({ queryKey: ['me'], queryFn: async () => (await api.get<{ user: PublicUser | null }>('/auth/me')).user, staleTime: 60_000, retry: false });
  return { user: q.data ?? null, loading: q.isLoading };
}
export function useAuthActions() {
  const qc = useQueryClient();
  const set = (user: PublicUser | null) => { qc.setQueryData(['me'], user); qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' }); };
  return {
    login: useMutation({ mutationFn: (b: { phone: string; password: string }) => api.post<{ user: PublicUser }>('/auth/login', b), onSuccess: (r) => set(r.user) }),
    register: useMutation({ mutationFn: (b: Record<string, string>) => api.post<{ user: PublicUser }>('/auth/register', b), onSuccess: (r) => set(r.user) }),
    logout: useMutation({ mutationFn: () => api.post('/auth/logout'), onSuccess: () => { qc.clear(); qc.setQueryData(['me'], null); } }),
  };
}
