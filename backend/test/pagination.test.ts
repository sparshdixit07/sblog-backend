import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request } from "express";

import { paginationInfo, parsePagination, parseSearch } from "../src/http/pagination.js";

function requestWithQuery(query: Record<string, unknown>): Request {
  return { query } as Request;
}

test("pagination applies defaults and calculates offsets", () => {
  assert.deepEqual(parsePagination(requestWithQuery({})), {
    page: 1,
    limit: 20,
    offset: 0,
  });
  assert.deepEqual(parsePagination(requestWithQuery({ page: "3", limit: "25" })), {
    page: 3,
    limit: 25,
    offset: 50,
  });
  assert.deepEqual(
    paginationInfo({ page: 3, limit: 25, offset: 50 }, 51),
    { page: 3, limit: 25, total: 51, totalPages: 3 }
  );
});

test("pagination rejects malformed and excessive values", () => {
  assert.equal(parsePagination(requestWithQuery({ page: "0" })), null);
  assert.equal(parsePagination(requestWithQuery({ page: "1.5" })), null);
  assert.equal(parsePagination(requestWithQuery({ page: "1000001" })), null);
  assert.equal(parsePagination(requestWithQuery({ limit: "101" })), null);
});

test("search trims valid text and rejects invalid query shapes", () => {
  assert.equal(parseSearch(requestWithQuery({ q: "  editorial  " })), "editorial");
  assert.equal(parseSearch(requestWithQuery({ q: "x".repeat(101) })), null);
  assert.equal(parseSearch(requestWithQuery({ q: ["first", "second"] })), null);
});
