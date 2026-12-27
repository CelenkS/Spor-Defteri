// Testler için: food-db.js, recipe-engine.js, mutfak-core.js ve takviye-core.js'i tarayıcı olmadan yükler.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export function load() {
  const ctx = vm.createContext({ window: {}, console });
  for (const f of ['food-db.js', 'recipe-engine.js', 'mutfak-core.js', 'takviye-core.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return { M: ctx.window.MutfakCore, T: ctx.window.TakviyeCore, E: ctx.window.RecipeEngine };
}
/* vm bağlamında üretilen nesneleri karşılaştırmak için düz JSON'a çevir */
export const plain = (o) => JSON.parse(JSON.stringify(o));
