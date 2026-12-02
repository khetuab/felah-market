import { config } from './config';
import { logger } from './logger';
import { createRepo } from './repo';
import { setRepo } from './store';
import { createApp } from './http/app';
import { expireUnpaidOrders } from './services/orders';

async function main() {
  const repo = createRepo();
  await repo.init();
  setRepo(repo);
  const app = createApp();
  const server = app.listen(config.port, () => logger.info(`Felah Market API listening on :${config.port} (${config.storage} storage)`));
  const timer = setInterval(() => expireUnpaidOrders().then((n) => n && logger.info({ n }, 'expired unpaid orders')).catch((err) => logger.error({ err }, 'expiry sweep failed')), 10 * 60_000);
  const stop = () => { clearInterval(timer); server.close(() => process.exit(0)); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}
main().catch((err) => { logger.fatal({ err }, 'failed to start'); process.exit(1); });
