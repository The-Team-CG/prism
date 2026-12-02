import { applyDecorators, Body, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import type { PrismRoute, PrismRouteParamName, PrismRouteResponse } from '@prism/types';
import { zodBody, zodQuery } from './zod-validation.pipe';

const METHOD = { GET: Get, POST: Post, PUT: Put, PATCH: Patch, DELETE: Delete } as const;

type Handler<R extends PrismRoute> = (...args: never[]) => Promise<PrismRouteResponse<R>> | PrismRouteResponse<R>;

export function Endpoint<R extends PrismRoute>(route: R) {
  const decorate = applyDecorators(METHOD[route.method](route.path), HttpCode(route.status ?? 200));
  return <T extends Handler<R>>(target: object, key: string | symbol, descriptor: TypedPropertyDescriptor<T>) => {
    decorate(target, key, descriptor);
  };
}

export function RouteBody(route: PrismRoute & { body: NonNullable<PrismRoute['body']> }): ParameterDecorator {
  return Body(zodBody(route.body));
}

export function RouteQuery(route: PrismRoute & { query: NonNullable<PrismRoute['query']> }): ParameterDecorator {
  return Query(zodQuery(route.query));
}

export function RouteParam<R extends PrismRoute>(_route: R, name: PrismRouteParamName<R>): ParameterDecorator {
  return Param(name);
}
