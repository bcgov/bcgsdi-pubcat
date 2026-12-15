import express, { Request, Response } from 'express';
import { sendErrorResponse } from '../core/error-handling.js';
import { handleAsync } from '../core/express-middleware.js';
import { SeriesCategoryService } from '../services/series-category-service.js';

const seriesCategoryRouter = express.Router({ mergeParams: true });

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

seriesCategoryRouter.get(
  '/',
  handleAsync(async (req: Request, res: Response) => {
    try {
      const seriesCategories = await SeriesCategoryService.getSeriesCategories();
      return res.status(200).json(seriesCategories);
    } catch {
      return sendErrorResponse(res, 500);
    }
  }),
);

export { seriesCategoryRouter };
