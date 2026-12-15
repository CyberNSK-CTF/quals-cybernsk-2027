export interface PaginatedDTO<T> {
  items: T[];
  total: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

export interface PageParams {
  page: number;
  pageSize: number;
}

export function toPage<D, T>(dto: PaginatedDTO<D>, params: PageParams, map: (d: D) => T): Page<T> {
  return {
    items: dto.items.map(map),
    total: dto.total,
    page: params.page,
    pageSize: params.pageSize,
    pageCount: Math.max(1, Math.ceil(dto.total / params.pageSize)),
  };
}

export type TimeRange = '7d' | '30d' | '90d';
