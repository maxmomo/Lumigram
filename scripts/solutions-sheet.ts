/**
 * Solution book: every level drawn with its solution in place and the path of its light, as one
 * printable HTML page (A4, six levels per page). Print it to PDF from a browser.
 *
 *   npx tsx scripts/solutions-sheet.ts > solutions.html
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { compileLevel, COLOR_MASK, DX, DY, type LevelJSON, type PieceJSON } from '../src/engine/level';
import { createBeams, propagate } from '../src/engine/beams';
import { LETTER_LEVELS, CODE } from '../src/ui/story';

const root = join(import.meta.dirname, '..');
const read = (dir: string) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as LevelJSON);
const levels = [...read(join(root, 'src/levels')), ...read(join(root, 'src/levels/bonus'))].sort((a, b) => a.id - b.id);
const fr = JSON.parse(readFileSync(join(root, 'src/i18n/fr.json'), 'utf8')) as Record<string, string>;
const MAIN = levels.filter((l) => l.id <= 180).length;

const MASK_CSS = ['#555', '#ff3b4f', '#2fe07a', '#ffd23d', '#3d7bff', '#ff4fe0', '#2ee6ff', '#ffffff'];
const css = (name: keyof typeof COLOR_MASK) => MASK_CSS[COLOR_MASK[name]];
const DIR = { N: 0, E: 1, S: 2, W: 3 } as const;
const KIND_FR: Record<string, string> = { mirror: 'miroir', mirror1: 'miroir simple face', prism: 'séparateur', filter: 'filtre', dichroic: 'miroir coloré', rainbow: 'prisme' };
const COLOR_FR: Record<string, string> = { R: 'rouge', G: 'vert', B: 'bleu', Y: 'jaune', C: 'cyan', M: 'magenta', W: 'blanc' };

const C = 30; // cell size

function pieceSvg(p: PieceJSON, x: number, y: number, role: 'sol' | 'fixed' | 'turned'): string {
  const cx = x * C + C / 2;
  const cy = y * C + C / 2;
  const h = C * 0.36;
  const stroke = role === 'sol' ? '#ffffff' : '#bdbdc6';
  let s = role === 'sol' ? `<rect x="${x * C + 2}" y="${y * C + 2}" width="${C - 4}" height="${C - 4}" rx="4" fill="none" stroke="#f5c451" stroke-width="2"/>` : '';
  if (role === 'turned') s += `<rect x="${x * C + 2}" y="${y * C + 2}" width="${C - 4}" height="${C - 4}" rx="4" fill="none" stroke="#f5c451" stroke-width="1.4" stroke-dasharray="3 2"/>`;
  const slash = (o: string | undefined, col: string, w: number) =>
    o === '/' ? `<line x1="${cx - h}" y1="${cy + h}" x2="${cx + h}" y2="${cy - h}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>` : `<line x1="${cx - h}" y1="${cy - h}" x2="${cx + h}" y2="${cy + h}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  switch (p.kind) {
    case 'mirror':
      s += slash(p.o, stroke, 3);
      break;
    case 'mirror1': {
      const r = p.r ?? 0;
      const o = r % 2 === 0 ? '/' : '\\';
      s += slash(o, stroke, 3);
      // Back of the mirror: a dark band on the side that does not reflect.
      const back = [[1, 1], [-1, 1], [-1, -1], [1, -1]][r];
      s += `<line x1="${cx - h + back[0] * 3}" y1="${cy + (o === '/' ? h : -h) + back[1] * 3}" x2="${cx + h + back[0] * 3}" y2="${cy + (o === '/' ? -h : h) + back[1] * 3}" stroke="#777" stroke-width="2.4" stroke-linecap="round"/>`;
      break;
    }
    case 'prism':
      s += `<polygon points="${cx},${cy - h} ${cx + h},${cy} ${cx},${cy + h} ${cx - h},${cy}" fill="none" stroke="${stroke}" stroke-width="2"/>`;
      break;
    case 'filter':
      s += `<rect x="${cx - h * 0.8}" y="${cy - h * 0.8}" width="${h * 1.6}" height="${h * 1.6}" rx="2" fill="${css(p.color!)}" fill-opacity=".55" stroke="${stroke}" stroke-width="1.5"/>`;
      break;
    case 'dichroic':
      s += slash(p.o, css(p.color!), 3.4);
      break;
    case 'rainbow':
      s += `<polygon points="${cx},${cy - h} ${cx + h},${cy + h * 0.8} ${cx - h},${cy + h * 0.8}" fill="none" stroke="${stroke}" stroke-width="2"/>`;
      break;
  }
  return s;
}

function board(l: LevelJSON): string {
  const W = l.cols * C;
  const H = l.rows * C;
  const fixedPlain = (l.fixed ?? []).filter((p) => !p.turn);
  const L = compileLevel({ ...l, fixed: [...fixedPlain, ...(l.turned ?? []), ...l.solution], turned: [], inventory: [] });
  const B = createBeams(L);
  propagate(L, L.type, L.param, B);
  let g = `<rect width="${W}" height="${H}" fill="#141417"/>`;
  for (let x = 1; x < l.cols; x++) g += `<line x1="${x * C}" y1="0" x2="${x * C}" y2="${H}" stroke="#26262c" stroke-width="1"/>`;
  for (let y = 1; y < l.rows; y++) g += `<line x1="0" y1="${y * C}" x2="${W}" y2="${y * C}" stroke="#26262c" stroke-width="1"/>`;
  for (const [x, y] of l.walls ?? []) g += `<rect x="${x * C + 1}" y="${y * C + 1}" width="${C - 2}" height="${C - 2}" fill="#3a3a42"/>`;
  // Light: from each cell centre toward each side it leaves by, into the neighbour's centre.
  let beams = '';
  for (let c = 0; c < L.cells; c++)
    for (let d = 0; d < 4; d++) {
      const m = B.out[c * 4 + d];
      if (!m) continue;
      const x = c % l.cols;
      const y = Math.floor(c / l.cols);
      const nx = x + DX[d];
      const ny = y + DY[d];
      const inside = nx >= 0 && ny >= 0 && nx < l.cols && ny < l.rows;
      const x2 = inside ? nx * C + C / 2 : x * C + C / 2 + (DX[d] * C) / 2;
      const y2 = inside ? ny * C + C / 2 : y * C + C / 2 + (DY[d] * C) / 2;
      beams += `<line x1="${x * C + C / 2}" y1="${y * C + C / 2}" x2="${x2}" y2="${y2}" stroke="${MASK_CSS[m]}" stroke-width="2.2" stroke-opacity=".85" stroke-linecap="round"/>`;
    }
  g += beams;
  for (const t of l.crystals ?? []) g += `<circle cx="${t.at[0] * C + C / 2}" cy="${t.at[1] * C + C / 2}" r="${C * 0.3}" fill="none" stroke="${css(t.color)}" stroke-width="2.4"/>`;
  for (const [x, y] of l.darks ?? []) g += `<circle cx="${x * C + C / 2}" cy="${y * C + C / 2}" r="${C * 0.3}" fill="#0b0b0d" stroke="#8a8a96" stroke-width="1.6"/><path d="M${x * C + C / 2 + 2} ${y * C + C / 2 - 5}a5 5 0 1 0 3 8 6 6 0 0 1-3-8z" fill="#8a8a96"/>`;
  (l.portals ?? []).forEach((ends, i) =>
    ends.forEach(([x, y]) => (g += `<circle cx="${x * C + C / 2}" cy="${y * C + C / 2}" r="${C * 0.32}" fill="#2a1e12" stroke="#c98a4a" stroke-width="1.6"/><text x="${x * C + C / 2}" y="${y * C + C / 2 + 4}" font-size="11" fill="#f0c890" text-anchor="middle" font-weight="700">${i + 1}</text>`)),
  );
  (l.relays ?? []).forEach((r, i) => {
    g += `<rect x="${r.at[0] * C + 6}" y="${r.at[1] * C + 6}" width="${C - 12}" height="${C - 12}" rx="3" fill="#1d2430" stroke="#7fb2ff" stroke-width="1.4"/><text x="${r.at[0] * C + C / 2}" y="${r.at[1] * C + C / 2 + 4}" font-size="10" fill="#cfe2ff" text-anchor="middle">S${i + 1}</text>`;
    g += `<rect x="${r.out[0] * C + 5}" y="${r.out[1] * C + 5}" width="${C - 10}" height="${C - 10}" rx="3" fill="#1d2430" stroke="#7fb2ff" stroke-width="1.4"/><text x="${r.out[0] * C + C / 2}" y="${r.out[1] * C + C / 2 + 4}" font-size="10" fill="#cfe2ff" text-anchor="middle">R${i + 1}</text>`;
  });
  for (const t of l.targets) {
    const [x, y] = t.at;
    g += `<circle cx="${x * C + C / 2}" cy="${y * C + C / 2}" r="${C * 0.34}" fill="${css(t.color)}" fill-opacity=".22" stroke="${css(t.color)}" stroke-width="2.2"/>`;
  }
  for (const s of l.sources) {
    const [x, y] = s.at;
    const d = DIR[s.dir];
    const cx = x * C + C / 2;
    const cy = y * C + C / 2;
    g += `<rect x="${x * C + 6}" y="${y * C + 6}" width="${C - 12}" height="${C - 12}" rx="3" fill="${css(s.color)}"/>`;
    g += `<polygon points="${cx + DX[d] * 13},${cy + DY[d] * 13} ${cx + DX[d] * 7 - DY[d] * 4},${cy + DY[d] * 7 + DX[d] * 4} ${cx + DX[d] * 7 + DY[d] * 4},${cy + DY[d] * 7 - DX[d] * 4}" fill="#fff"/>`;
  }
  for (const p of fixedPlain) g += pieceSvg(p, p.at[0], p.at[1], 'fixed');
  for (const p of l.turned ?? []) g += pieceSvg(p, p.at[0], p.at[1], 'turned');
  for (const p of l.solution) g += pieceSvg(p, p.at[0], p.at[1], 'sol');
  return `<svg viewBox="-1 -1 ${W + 2} ${H + 2}" width="${W * 0.86}" height="${H * 0.86}">${g}</svg>`;
}

function card(l: LevelJSON): string {
  const secret = l.id > MAIN;
  const ch = Math.ceil(l.id / 6);
  const title = secret ? `Le Prisme · ${l.id - MAIN}` : `Niveau ${String(l.id).padStart(2, '0')}`;
  const sub = secret ? 'Chapitre secret' : `Chapitre ${ch} · ${fr[`chap_${ch}`] ?? ''}`;
  const li = LETTER_LEVELS.indexOf(l.id);
  const letter = li >= 0 ? `<span class="letter">Lettre « ${CODE[li]} » (${li + 1}/7)</span>` : '';
  const inv = l.inventory.map((i) => `${i.n} ${KIND_FR[i.kind]}${i.n > 1 ? 's' : ''}${i.color ? ' ' + COLOR_FR[i.color] : ''}`).join(', ');
  const turn = (l.turned ?? []).length ? ` · ${(l.turned ?? []).length} pièce(s) à tourner (pointillés)` : '';
  return `<div class="card"><div class="head"><b>${title}</b><span>${sub}</span>${letter}</div>${board(l)}<p class="inv">À placer : ${inv || 'rien'}${turn}</p></div>`;
}

const pages: string[] = [];
for (let i = 0; i < levels.length; i += 6) pages.push(`<section class="page">${levels.slice(i, i + 6).map(card).join('')}</section>`);

process.stdout.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Lumigram · solutions</title><style>
@page { size: A4; margin: 10mm; }
body { margin: 0; font-family: Inter, 'Helvetica Neue', Arial, sans-serif; color: #1b1b1f; }
.cover { height: 270mm; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; page-break-after: always; }
.cover h1 { font-size: 40px; margin: 0 0 8px; } .cover p { margin: 4px 0; color: #555; max-width: 140mm; line-height: 1.5; }
.legend { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; text-align: left; margin-top: 18px; font-size: 13px; }
.page { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: repeat(3, 1fr); gap: 6mm 6mm; height: 275mm; page-break-after: always; }
.card { display: flex; flex-direction: column; align-items: center; justify-content: flex-start; border: 1px solid #ddd; border-radius: 6px; padding: 4mm 3mm 2mm; overflow: hidden; }
.head { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: baseline; justify-content: center; margin-bottom: 2mm; font-size: 12px; }
.head b { font-size: 14px; } .head span { color: #777; }
.letter { color: #b07a00 !important; font-weight: 700; }
.inv { margin: 2mm 0 0; font-size: 10.5px; color: #444; text-align: center; }
svg { max-width: 100%; height: auto; max-height: 64mm; }
</style></head><body>
<div class="cover"><h1>Lumigram</h1><p>Solutions des ${MAIN} niveaux et des ${levels.length - MAIN} niveaux du chapitre secret.</p>
<p>Chaque niveau est dessiné avec sa solution en place et le trajet de la lumière.</p>
<div class="legend">
<b>Cadre doré</b><span>pièce à placer (la solution)</span>
<b>Cadre pointillé</b><span>pièce fixe à tourner, montrée dans sa bonne position</span>
<b>Gris</b><span>pièce fixe</span>
<b>Carré coloré + flèche</b><span>projecteur</span>
<b>Cercle coloré</b><span>ampoule à allumer</span>
<b>Anneau coloré</b><span>anneau à traverser avec la bonne couleur</span>
<b>Lune</b><span>ampoule de nuit (doit rester éteinte)</span>
<b>1, 2…</b><span>les deux bouts d'une fibre</span>
<b>S / R</b><span>capteur et projecteur d'un relais</span>
<b>Losange</b><span>séparateur ; triangle : prisme ; trait coloré : miroir coloré</span>
</div>
<p style="margin-top:18px">Énigme : les niveaux ${LETTER_LEVELS.join(', ')} dessinent les lettres de ${CODE}.</p></div>
${pages.join('\n')}
</body></html>`);
