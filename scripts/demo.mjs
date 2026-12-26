// 내 컴퓨터에서 게임을 켜고 시험 반을 만든다. 끄려면 Ctrl+C
import { startServer } from '../tests/server/start.mjs';
import { createSampleClass } from './dev-class.mjs';

const server = await startServer({ port: Number(process.env.PORT ?? 8787) });
console.log(`\n주소: ${server.url}`);
await createSampleClass(server.url);
console.log('\n창 두 개를 열어 서로 다른 별명으로 들어가 보세요. 끄려면 Ctrl+C');
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.stop().then(() => process.exit()));
