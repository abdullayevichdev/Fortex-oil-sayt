// data.ts dagi mahsulotlardan supabase/02_seed.sql faylini yaratadi.
// Ishga tushirish: node scripts/generate-seed.mjs
import { build } from 'esbuild';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(mkdtempSync(join(tmpdir(), 'fortex-seed-')), 'data.mjs');
await build({ entryPoints: ['data.ts'], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const { initialProducts } = await import(pathToFileURL(out).href);

const q = (s) => `'${String(s ?? '').replace(/'/g, "''")}'`;
const arrText = (a) => `array[${a.map(q).join(', ')}]::text[]`;
const arrNum = (a) => `array[${a.map((n) => Number(n) || 0).join(', ')}]::bigint[]`;

const rows = initialProducts.map((p, i) => `  (${[
  q(p.id), q(p.name), q(p.category), arrText(p.liters), arrNum(p.price_uzs),
  p.stock ? `array[${p.stock.join(', ')}]::int[]` : 'null',
  q(p.image_url), q(p.description), arrText(p.tags || []),
  `${q(JSON.stringify(p.seo || {}))}::jsonb`, String(p.sales || 0), String(i + 1),
].join(', ')})`);

const sql = `-- =====================================================================
--  FORTEX — boshlang'ich mahsulotlar (${initialProducts.length} ta). 01_schema.sql dan KEYIN ishga tushiring.
--  Bu fayl avtomatik yaratilgan: node scripts/generate-seed.mjs
--  Qayta ishga tushirilsa mavjud mahsulotlar o'zgarmaydi (on conflict do nothing).
-- =====================================================================
insert into public.products (id, name, category, liters, price_uzs, stock, image_url, description, tags, seo, sales, position)
values
${rows.join(',\n')}
on conflict (id) do nothing;
`;
writeFileSync('supabase/02_seed.sql', sql);
console.log(`supabase/02_seed.sql: ${initialProducts.length} ta mahsulot`);
