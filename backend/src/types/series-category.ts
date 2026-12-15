import { series_category } from '../generated/prisma/client.js';

export type ApiSeriesCategory = Omit<
  series_category,
  | 'series_category_guid'
  | 'is_avail_as_public_search_filter'
  | 'create_timestamp'
  | 'update_timestamp'
  | 'create_db_user'
  | 'update_db_user'
>;
