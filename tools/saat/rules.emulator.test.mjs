// firestore.rules için gelen kutusu (inbox) kural testleri — SADECE yerel Firestore emülatörüne karşı çalışır.
// Gerçek Firestore'a asla dokunmaz: FIRESTORE_EMULATOR_HOST yoksa testleri atlar.
// Çalıştırma: java -jar cloud-firestore-emulator.jar --host 127.0.0.1 --port <PORT> --project_id demo-saat
//             FIRESTORE_EMULATOR_HOST=127.0.0.1:<PORT> node --test tools/saat/rules.emulator.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const PROJECT = 'demo-saat';
const here = path.dirname(fileURLToPath(import.meta.url));
const RULES = readFileSync(path.join(here, '..', '..', 'firestore.rules'), 'utf8');
const skip = !HOST || !/^(127\.0\.0\.1|localhost):\d+$/.test(HOST) ? 'FIRESTORE_EMULATOR_HOST (yerel) tanımlı değil' : false;
const BASE = `http://${HOST}/v1/projects/${PROJECT}/databases/(default)/documents`;

function b64url(o) { return Buffer.from(JSON.stringify(o)).toString('base64url'); }
function token(uid) {
  const now = Math.floor(Date.now() / 1000);
  return b64url({ alg: 'none', typ: 'JWT' }) + '.' + b64url({
    iss: 'https://securetoken.google.com/' + PROJECT, aud: PROJECT, auth_time: now, user_id: uid, sub: uid,
    iat: now, exp: now + 3600, firebase: { sign_in_provider: 'anonymous', identities: {} }
  }) + '.';
}
function enc(v) {
  if (v === null) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  const f = {}; for (const k of Object.keys(v)) f[k] = enc(v[k]); return { mapValue: { fields: f } };
}
function fields(o) { const f = {}; for (const k of Object.keys(o)) f[k] = enc(o[k]); return { fields: f }; }
async function req(method, url, uid, body) {
  const headers = { 'content-type': 'application/json' };
  if (uid) headers.authorization = 'Bearer ' + token(uid);
  const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return r.status;
}
const create = (uid, owner, id, data) => req('POST', `${BASE}/sporDefteri/${owner}/inbox?documentId=${encodeURIComponent(id)}`, uid, fields(data));
let n = 0;
const cid = () => 'test' + Date.now() + '-' + (n++);
const okSet = (id) => ({ type: 'set', src: 'watch', cid: id, day: '2026-12-27', exerciseName: 'Pec Deck', weight: '62,5', reps: '8' });

test('inbox kuralları (emülatör)', { skip }, async (t) => {
  const put = await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}:securityRules`, {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: RULES }] } })
  });
  assert.equal(put.status, 200, 'kurallar emülatöre yüklenemedi: ' + await put.text());
  await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });

  await t.test('sahibi geçerli set olayını yazabilir (metin sayılar)', async () => { const id = cid(); assert.equal(await create('alice', 'alice', id, okSet(id)), 200); });
  await t.test('sahibi sayı tipleriyle yazabilir', async () => {
    const id = cid(); assert.equal(await create('alice', 'alice', id, { ...okSet(id), weight: 60, reps: 10 }), 200);
    const id2 = cid(); assert.equal(await create('alice', 'alice', id2, { ...okSet(id2), weight: 62.5, reps: 12 }), 200);
  });
  await t.test('son seti tekrarla (repeat) hareketsiz yazılabilir', async () => {
    const id = cid(); assert.equal(await create('alice', 'alice', id, { type: 'set', repeat: true, src: 'watch', cid: id, day: '2026-12-27' }), 200);
  });
  await t.test('workout_start / workout_end / rest', async () => {
    for (const type of ['workout_start', 'workout_end', 'rest']) { const id = cid(); assert.equal(await create('alice', 'alice', id, { type, src: 'shortcut', cid: id, ts: '2026-12-27T10:00:00+03:00' }), 200, type); }
  });
  await t.test('Ayarlar\'daki Kısayol gövde şablonları kabul edilir', async () => {
    const html = readFileSync(path.join(here, '..', '..', 'index.html'), 'utf8');
    for (const name of ['SAAT_SET_TEMPLATE', 'SAAT_REPEAT_TEMPLATE']) {
      const m = html.match(new RegExp('var ' + name + " = '([^']+)'"));
      assert.ok(m, name + ' bulunamadı');
      const id = cid();
      const body = m[1].replace('KIMLIK', id).replace('GUN', '2026-12-27').replace('HAREKET', 'Pec Deck · 40 kg × 12').replace('KILO', '42,5').replace('TEKRAR', '10');
      const r = await fetch(`${BASE}/sporDefteri/alice/inbox?documentId=${id}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token('alice') }, body });
      assert.equal(r.status, 200, name + ': ' + await r.text());
    }
  });
  await t.test('oturumsuz yazamaz', async () => { const id = cid(); assert.equal(await create(null, 'alice', id, okSet(id)), 403); });
  await t.test('başkasının kutusuna yazamaz', async () => { const id = cid(); assert.equal(await create('mallory', 'alice', id, okSet(id)), 403); });
  await t.test('belge kimliği cid ile aynı olmalı', async () => { const id = cid(); assert.equal(await create('alice', 'alice', id, okSet(id + 'x')), 403); });
  await t.test('kısa/garip kimlik reddedilir', async () => { assert.equal(await create('alice', 'alice', 'kisa', okSet('kisa')), 403); });
  const bad = {
    'tekrar 0': { reps: 0 }, 'tekrar 201': { reps: 201 }, 'tekrar metin 250': { reps: '250' }, 'tekrar ondalık': { reps: 8.5 },
    'kilo -1': { weight: -1 }, 'kilo 1000,5': { weight: '1000,5' }, 'kilo 1001': { weight: 1001 }, 'kilo harf': { weight: 'abc' },
    'bilinmeyen alan': { foo: 1 }, 'tür geçersiz': { type: 'hack' }, 'kaynak geçersiz': { src: 'web' },
    'uzun ad': { exerciseName: 'x'.repeat(121) }, 'boş ad': { exerciseName: '' }, 'gün biçimi': { day: '27.12.2026' },
    'repeat metin': { repeat: 'evet' }, 'ts çok uzun': { ts: 'x'.repeat(41) }
  };
  for (const [name, patch] of Object.entries(bad)) {
    await t.test('reddedilir: ' + name, async () => { const id = cid(); assert.equal(await create('alice', 'alice', id, { ...okSet(id), ...patch }), 403); });
  }
  await t.test('reddedilir: set için tekrar yok', async () => { const id = cid(); const d = okSet(id); delete d.reps; assert.equal(await create('alice', 'alice', id, d), 403); });
  await t.test('reddedilir: set için hareket yok', async () => { const id = cid(); const d = okSet(id); delete d.exerciseName; assert.equal(await create('alice', 'alice', id, d), 403); });
  await t.test('reddedilir: gün ve zaman yok', async () => { const id = cid(); const d = okSet(id); delete d.day; assert.equal(await create('alice', 'alice', id, d), 403); });
  await t.test('aynı cid ikinci kez yazılamaz (güncelleme yok)', async () => {
    const id = cid(); assert.equal(await create('alice', 'alice', id, okSet(id)), 200);
    assert.notEqual(await create('alice', 'alice', id, okSet(id)), 200);
    const patch = await req('PATCH', `${BASE}/sporDefteri/alice/inbox/${id}`, 'alice', fields({ ...okSet(id), reps: '9' }));
    assert.equal(patch, 403);
  });
  await t.test('okuma ve silme: sahibi evet, başkası hayır', async () => {
    const id = cid(); assert.equal(await create('alice', 'alice', id, okSet(id)), 200);
    assert.equal(await req('GET', `${BASE}/sporDefteri/alice/inbox/${id}`, 'mallory'), 403);
    assert.equal(await req('DELETE', `${BASE}/sporDefteri/alice/inbox/${id}`, 'mallory'), 403);
    assert.equal(await req('GET', `${BASE}/sporDefteri/alice/inbox/${id}`, 'alice'), 200);
    assert.equal(await req('DELETE', `${BASE}/sporDefteri/alice/inbox/${id}`, 'alice'), 200);
  });
  await t.test('mevcut ana belge kuralı değişmedi', async () => {
    assert.equal(await req('PATCH', `${BASE}/sporDefteri/alice`, 'alice', fields({ v: 1 })), 200);
    assert.equal(await req('GET', `${BASE}/sporDefteri/alice`, 'alice'), 200);
    assert.equal(await req('GET', `${BASE}/sporDefteri/alice`, 'mallory'), 403);
    assert.equal(await req('PATCH', `${BASE}/sporDefteri/alice`, 'mallory', fields({ v: 2 })), 403);
    assert.equal(await req('PATCH', `${BASE}/baskaKoleksiyon/x`, 'alice', fields({ v: 1 })), 403);
  });
});
