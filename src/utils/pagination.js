/* A query value that must be a single string (a repeated key arrives as an array). */
export const queryText = (value) => (typeof value === "string" ? value : undefined);

/* Page and limit from a query string, clamped to safe bounds. */
export const pageParams = (query, { defaultLimit = 20, maxLimit = 50 } = {}) => ({
  page: Math.max(parseInt(query.page, 10) || 1, 1),
  limit: Math.min(Math.max(parseInt(query.limit, 10) || defaultLimit, 1), maxLimit),
});
