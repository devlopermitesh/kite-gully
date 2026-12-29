import { startServer } from './server.ts';

const server = await startServer({
  port: Number(process.env.PORT ?? 3001),
  trustProxy: process.env.TRUST_PROXY === '1',
});
console.log(`Kite Gully server listening on port ${server.port}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void server.close().then(() => process.exit(0)));
}
