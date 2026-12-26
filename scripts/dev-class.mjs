// 내 컴퓨터에서 시험할 반을 만든다. 서버를 DEV_TOOLS로 켜 두어야 한다.
// 사용법: node scripts/dev-class.mjs [서버 주소] [여는 시간(분)]
export const SAMPLE = ['하람', '도윤', '서아', '지우', '민재'].map((name, i) => ({ name, pin: String(1111 * (i + 1)) }));

export async function createSampleClass(url, openMinutes = 120) {
  const r = await fetch(`${url}/dev/class`, {
    method: 'POST',
    body: JSON.stringify({ name: '시험 반', students: SAMPLE, openMinutes }),
  });
  if (!r.ok) throw new Error(`반을 만들지 못했어요 (${r.status}). DEV_TOOLS를 켰는지 확인해 주세요.`);
  const { code } = await r.json();
  console.log(`\n반 코드: ${code}  (${openMinutes}분 동안 열려요)`);
  for (const s of SAMPLE) console.log(`  ${s.name}  비밀번호 ${s.pin}`);
  return code;
}

if (import.meta.url === `file://${process.argv[1]}`)
  await createSampleClass(process.argv[2] ?? 'http://127.0.0.1:8787', Number(process.argv[3] ?? 120));
