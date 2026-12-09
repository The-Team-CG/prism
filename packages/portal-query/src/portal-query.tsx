"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, skipToken, useQuery, useQueryClient } from "@tanstack/react-query";

export type Resource<Params, Data> = {
  readonly name: string;
  readonly staleMs: number;
  readonly pollMs?: number;
  readonly fetch: (params: Params, signal: AbortSignal) => Promise<Data>;
};

export type ResourceState<Data> =
  | { status: "pending"; data: undefined; error: null; refreshing: boolean; retry: () => void }
  | { status: "ready"; data: Data; error: null; refreshing: boolean; retry: () => void }
  | { status: "error"; data: Data | undefined; error: Error; refreshing: boolean; retry: () => void };

const DEFAULT_STALE_MS = 30_000;

export function defineResource<Params, Data>(definition: {
  name: string;
  fetch: (params: Params, signal: AbortSignal) => Promise<Data>;
  staleMs?: number;
  pollMs?: number;
}): Resource<Params, Data> {
  return { staleMs: DEFAULT_STALE_MS, ...definition };
}

function resourceKey(resource: { name: string }, params?: unknown) {
  return params === undefined ? [resource.name] : [resource.name, params];
}

export function useResource<Params, Data>(resource: Resource<Params, Data>, params: Params | null): ResourceState<Data> {
  const query = useQuery({
    queryKey: resourceKey(resource, params),
    queryFn: params === null ? skipToken : ({ signal }) => resource.fetch(params, signal),
    staleTime: resource.staleMs,
    refetchInterval: resource.pollMs,
  });
  const refreshing = query.isFetching && query.status !== "pending";
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);
  if (query.status === "error") return { status: "error", data: query.data, error: query.error, refreshing, retry };
  if (query.status === "success") return { status: "ready", data: query.data, error: null, refreshing, retry };
  return { status: "pending", data: undefined, error: null, refreshing: false, retry };
}

export function usePrefetch() {
  const client = useQueryClient();
  return useCallback(
    <Params, Data>(resource: Resource<Params, Data>, params: Params) =>
      void client.prefetchQuery({
        queryKey: resourceKey(resource, params),
        queryFn: ({ signal }) => resource.fetch(params, signal),
        staleTime: resource.staleMs,
      }),
    [client],
  );
}

export function useFetchResource() {
  const client = useQueryClient();
  return useCallback(
    <Params, Data>(resource: Resource<Params, Data>, params: Params, options: { fresh?: boolean } = {}): Promise<Data> =>
      client.fetchQuery({
        queryKey: resourceKey(resource, params),
        queryFn: ({ signal }) => resource.fetch(params, signal),
        staleTime: options.fresh ? 0 : resource.staleMs,
      }),
    [client],
  );
}

const SIGNATURE_KEY = "portal-query:changed-signature";

export function useRefreshWhenChanged<Params, Data>(resource: Resource<Params, Data>, params: Params | null, signature: string) {
  const client = useQueryClient();
  const paramsKey = params === null ? null : JSON.stringify(params);
  useEffect(() => {
    if (params === null) return;
    client.setQueryDefaults([SIGNATURE_KEY], { gcTime: Infinity });
    const key = [SIGNATURE_KEY, ...resourceKey(resource, params)];
    const seen = client.getQueryData<string>(key);
    client.setQueryData(key, signature);
    if (seen !== undefined && seen !== signature) void client.invalidateQueries({ queryKey: resourceKey(resource, params) });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- paramsKey stands for params, which callers often rebuild each render
  }, [client, resource, paramsKey, signature]);
}

export function useInvalidate() {
  const client = useQueryClient();
  return useCallback(
    <Params, Data>(resource: Resource<Params, Data>, params?: Params) =>
      client.invalidateQueries({ queryKey: resourceKey(resource, params) }),
    [client],
  );
}

export function PortalQueryProvider({ actorKey, children }: { actorKey: string | null; children: ReactNode }) {
  const [cache, setCache] = useState(() => ({ actorKey, client: createClient() }));
  if (cache.actorKey !== actorKey) setCache({ actorKey, client: cache.actorKey === null ? cache.client : createClient() });
  useEffect(() => () => cache.client.clear(), [cache.client]);
  return <QueryClientProvider client={cache.client}>{children}</QueryClientProvider>;
}

function createClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: true, staleTime: DEFAULT_STALE_MS } } });
}
