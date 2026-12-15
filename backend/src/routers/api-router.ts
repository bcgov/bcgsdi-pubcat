import express from 'express';
import rateLimit from 'express-rate-limit';
import { healthRouter } from './health-router.js';
import { publicationRouter } from './publication-router.js';
import { seriesCategoryRouter } from './series-category-router.js';

const apiRouter = express.Router({ mergeParams: true });

const generalLimiter = rateLimit({
  windowMs: 60 * 1000, //1 minute
  limit: 400,
  standardHeaders: true,
  legacyHeaders: false,
});

apiRouter.use(generalLimiter);
apiRouter.use(express.json());

// Child routers
apiRouter.use('/health', healthRouter);
apiRouter.use('/publications', publicationRouter);
apiRouter.use('/series-categories', seriesCategoryRouter);
//apiRouter.use('/references', referenceRouter);

export { apiRouter };
