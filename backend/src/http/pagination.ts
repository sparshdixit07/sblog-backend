import type { Request } from "express";

export interface Pagination {
  page: number;
  limit: number;
  offset: number;
}

export function parsePagination(request: Request): Pagination | null {
  const page = parseIntegerQuery(request.query.page, 1, 1_000_000);
  const limit = parseIntegerQuery(request.query.limit, 20, 100);
  if (page === null || limit === null) {
    return null;
  }
  return { page, limit, offset: (page - 1) * limit };
}

export function parseSearch(request: Request): string | null {
  const raw = request.query.q;
  if (raw === undefined) {
    return "";
  }
  if (typeof raw !== "string" || raw.trim().length > 100) {
    return null;
  }
  return raw.trim();
}

export function paginationInfo(
  pagination: Pagination,
  total: number
): { page: number; limit: number; total: number; totalPages: number } {
  return {
    page: pagination.page,
    limit: pagination.limit,
    total,
    totalPages: Math.ceil(total / pagination.limit),
  };
}

function parseIntegerQuery(
  value: unknown,
  defaultValue: number,
  maximum: number
): number | null {
  if (value === undefined) {
    return defaultValue;
  }
  if (typeof value !== "string" || !/^[1-9]\d{0,8}$/.test(value)) {
    return null;
  }
  const number = Number(value);
  return Number.isSafeInteger(number) && number <= maximum ? number : null;
}
