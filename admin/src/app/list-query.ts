/** Filters shared by the admin list pages. */
export interface ListFilters {
  search: string;
  status: string;
  page: number;
}

/** The query string for a paginated admin list. */
export const listQuery = ({ search, status, page }: ListFilters) => {
  const query = new URLSearchParams({ page: String(page), limit: '20' });
  if (search.trim()) query.set('search', search.trim());
  if (status) query.set('status', status);
  return query.toString();
};
