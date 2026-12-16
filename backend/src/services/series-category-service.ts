import { SeriesCategoryAdapter } from '../adapters/series-category-adapter.js';
import { prisma } from '../core/prisma.js';
import { ApiSeriesCategory } from '../types/series-category.js';

export const SeriesCategoryService = {
  async getSeriesCategories(): Promise<ApiSeriesCategory[]> {
    const seriesCategories = await prisma.series_category.findMany({
      where: {
        series: {
          some: {
            publication: {
              some: {},
            },
          },
        },
      },
      distinct: ['title'],
      select: {
        title: true,
      },
      orderBy: {
        title: 'asc',
      },
    });
    return seriesCategories.map(SeriesCategoryAdapter.toApi);
  },
};
