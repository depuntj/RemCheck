import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { api } from './api';

/**
 * Photos sit behind the bearer token, which an <img src> cannot send: fetch the bytes
 * through the API client and hand the element an object URL instead.
 */
export function useAuthedImage(url: string | null | undefined) {
  const path = url?.replace(/^\/api/, '') ?? null;
  const query = useQuery({
    queryKey: ['image', path],
    queryFn: () => api<Blob>(path!),
    enabled: path !== null,
    staleTime: Infinity,
  });
  const objectUrl = useMemo(
    () => (query.data instanceof Blob ? URL.createObjectURL(query.data) : null),
    [query.data],
  );
  useEffect(() => () => void (objectUrl && URL.revokeObjectURL(objectUrl)), [objectUrl]);
  return { src: objectUrl, isPending: query.isPending && path !== null, isError: query.isError };
}
