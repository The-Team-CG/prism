import { applyDecorators, Body, Delete, Get, HttpCode, Logger, Param, Patch, Post, Put, Query } from '@nestjs/common';
import type { PrismRoute, PrismRouteEvent, PrismRouteParamName, PrismRouteResponse, PrismStreamRoute } from '@prism/types';
import type { Response } from 'express';
import { zodBody, zodQuery } from './zod-validation.pipe';

const METHOD = { GET: Get, POST: Post, PUT: Put, PATCH: Patch, DELETE: Delete } as const;

type Handler<R extends PrismRoute> = (...args: never[]) => Promise<PrismRouteResponse<R>> | PrismRouteResponse<R>;

export function Endpoint<R extends PrismRoute>(route: R) {
  const decorate = applyDecorators(METHOD[route.method](route.path), HttpCode(route.status ?? 200));
  return <T extends Handler<R>>(target: object, key: string | symbol, descriptor: TypedPropertyDescriptor<T>) => {
    decorate(target, key, descriptor);
  };
}

export function StreamEndpoint(route: PrismStreamRoute) {
  return applyDecorators(Post(route.path), HttpCode(200));
}

const streamLogger = new Logger('EventStream');

export async function writeEventStream<R extends PrismStreamRoute>(
  route: R,
  response: Response,
  run: (send: (event: PrismRouteEvent<R>) => void, signal: AbortSignal) => Promise<void>,
): Promise<void> {
  const abort = new AbortController();
  response.status(200);
  response.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  response.flushHeaders();
  response.on('close', () => {
    if (!response.writableEnded) abort.abort(new Error('Client disconnected'));
  });
  const send = (event: PrismRouteEvent<R>) => {
    if (!response.destroyed && !response.writableEnded) response.write(`data: ${JSON.stringify(event)}

`);
  };
  try {
    await run(send, abort.signal);
  } catch (error) {
    if (!abort.signal.aborted) streamLogger.error(`${route.method} /${route.path} stopped: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    if (!response.writableEnded) response.end();
  }
}

export function RouteBody(route: Pick<PrismRoute, 'body'> & { body: NonNullable<PrismRoute['body']> }): ParameterDecorator {
  return Body(zodBody(route.body));
}

export function RouteQuery(route: PrismRoute & { query: NonNullable<PrismRoute['query']> }): ParameterDecorator {
  return Query(zodQuery(route.query));
}

export function RouteParam<R extends PrismRoute | PrismStreamRoute>(_route: R, name: PrismRouteParamName<R>): ParameterDecorator {
  return Param(name);
}
