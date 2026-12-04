import { Router } from 'express';

/** Health check for people and monitoring tools. */
export function systemRoutes({ db, logger }) {
  const router = Router();

  router.get('/health', async (req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch (err) {
      logger.error({ err, requestId: req.id }, 'Health check failed');
      res.status(503).json({ status: 'unavailable' });
    }
  });

  return router;
}
