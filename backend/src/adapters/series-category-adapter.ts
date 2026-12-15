import { series_category } from '../generated/prisma/client.js';
import { ApiSeriesCategory } from '../types/series-category.js';

export const SeriesCategoryAdapter = {
  toApi(sc: series_category | ApiSeriesCategory): ApiSeriesCategory {
    return {
      title: sc.title,
    };
  },
};
