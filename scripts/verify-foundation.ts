import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { BGM_TRACKS, ProceduralBgmEngine } from '../src/services/proceduralBgmEngine.ts';
import { moderateChatMessage, sanitizeDisplayChatText } from '../src/utils/chatModeration.ts';
import { getAreaPalette, resolveVisualArea, type TimeOfDayPhase, type VisualAreaId } from '../src/components/worldEffects.ts';
import {
  computeWorldMetrics,
  isDangerMountainZone,
  isPeacefulVillageZone,
  resolveRespawnSavePoint,
} from '../src/utils/worldMath.ts';
import { evaluateSkillAvailability, FISH_SPECIES, WILD_BEAST_SPECIES } from '../src/gameData.ts';

function runFoundationChecks() {
  const rootDir = process.cwd();

  // 1. Kontrak Routing Vercel (cegah 404 SPA / API)
  const vercelRaw = fs.readFileSync(path.join(rootDir, 'vercel.json'), 'utf8');
  const vercelCfg = JSON.parse(vercelRaw) as { rewrites?: Array<{ source: string; destination: string }> };
  const rewrites = vercelCfg.rewrites || [];
  assert.ok(
    rewrites.some((r) => r.source === '/api/(.*)' && r.destination === '/api/index'),
    'vercel.json harus meneruskan /api/(.*) ke /api/index',
  );
  assert.ok(
    rewrites.some((r) => r.source.includes('(?!api/)') && r.destination === '/index.html'),
    'vercel.json harus mengecualikan /api/ pada fallback SPA',
  );

  // 2. Kontrak Serverless Mandiri api/index.ts (cegah 500 ERR_MODULE_NOT_FOUND di Node ESM Vercel)
  const apiSource = fs.readFileSync(path.join(rootDir, 'api/index.ts'), 'utf8');
  assert.ok(
    !/from\s+['"]\.\.\//.test(apiSource),
    'api/index.ts tidak boleh memiliki import relatif ../ ke src/',
  );
  assert.ok(
    !apiSource.includes('lucide-react'),
    'api/index.ts tidak boleh mengimpor paket UI frontend',
  );

  // Uji langsung api/index.ts pada Node ESM murni (--experimental-strip-types)
  execFileSync(
    process.execPath,
    [
      '--experimental-strip-types',
      '-e',
      `
      import assert from 'node:assert/strict';
      import http from 'node:http';
      import app from './api/index.ts';
      const server = http.createServer(app);
      await new Promise((r) => server.listen(0, '127.0.0.1', r));
      const { port } = server.address();
      const base = 'http://127.0.0.1:' + port;
      try {
        const health = await fetch(base + '/api/health').then((r) => r.json());
        assert.equal(health.ok, true);
        const secret = 'foundation-check-secret-0123456789';
        const enter = await fetch(base + '/api/auth/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'login', personalId: 'VERIFY1', playerName: 'Verifier', accountSecret: secret }),
        }).then((r) => r.json());
        assert.equal(enter.ok, true);
        const badChat = await fetch(base + '/api/world/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Verifier',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            text: 'f u c k ngentot',
            channel: 'dunia',
          }),
        });
        assert.equal(badChat.status, 400);
        const goodChat = await fetch(base + '/api/world/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Verifier',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            text: 'Salam damai dari Desa Nusantara!',
            channel: 'dunia',
          }),
        });
        assert.equal(goodChat.status, 200);
      } finally {
        server.close();
      }
      `,
    ],
    { cwd: rootDir, stdio: 'inherit' },
  );

  // 3. Kontrak Musik BGM Prosedural (10 track, melodi seruling, ketegangan tenang/wajar)
  const trackList = Object.values(BGM_TRACKS);
  assert.equal(trackList.length, 10, 'Harus terdapat tepat 10 track BGM');
  for (const track of trackList) {
    assert.equal(track.leadInstrument, 'seruling', `Lead instrument ${track.id} harus seruling`);
  }
  assert.ok(BGM_TRACKS.pertempuran.bpm <= 115, 'BPM pertempuran harus terkendali');
  assert.ok(BGM_TRACKS.pertempuran_boss.bpm <= 122, 'BPM boss harus terkendali');

  // 4. Kontrak Moderasi Obrolan Ramah Anak & Anti-Perundungan
  for (const unsafe of [
    'fuck',
    'ngentot',
    'ngewe',
    'ewe',
    'kanjut',
    'heunceut',
    'jancuk',
    'f u c k',
    'ng3nt0t',
    'k0nt0l',
    'dasar bodoh',
    'mati aja',
  ]) {
    assert.equal(moderateChatMessage(unsafe).allowed, false, `Harus memblokir: ${unsafe}`);
  }
  for (const safe of [
    'Alat pancing ini berfungsi dengan baik.',
    'Ayo memancing ikan di pantai saat senja!',
    'Selamat belajar ilmu pengetahuan alam.',
  ]) {
    assert.equal(moderateChatMessage(safe).allowed, true, `Tidak boleh memblokir kata aman: ${safe}`);
  }
  assert.ok(sanitizeDisplayChatText('ngentot').includes('disaring'));

  // 5. Kontrak Dunia 3D, Zona Aman, Ikan Aneh, Hewan Buas & Palet Visual Tahap 2
  assert.equal(isPeacefulVillageZone(0, 0, 160), true);
  assert.equal(isDangerMountainZone(0, 0, 160), false);
  assert.equal(isDangerMountainZone(52, -48, 160), true);
  assert.ok(FISH_SPECIES.length >= 6);
  assert.ok(WILD_BEAST_SPECIES.length >= 4);
  assert.ok(computeWorldMetrics(25, 25).worldSize > 160);

  const areas: VisualAreaId[] = ['desa', 'hutan', 'gurun', 'gua', 'pegunungan'];
  const phases: TimeOfDayPhase[] = ['day', 'dusk', 'night'];
  for (const area of areas) {
    for (const phase of phases) {
      const pal = getAreaPalette(area, phase);
      assert.equal(pal.id, area);
      assert.ok(pal.sunIntensity > 0);
    }
  }
  assert.equal(resolveVisualArea('Desa Damai Nusantara', true), 'gua');

  // 6. Kontrak Survival Skill Gating (Api, Es, Petir, Sembuh) & Respawn Save Point + Suara Hewan
  assert.equal(typeof ProceduralBgmEngine.prototype.playAnimalSfx, 'function');
  const starterState = { unlockedTechs: [] as string[], inventory: { kayu: 5, serat: 5 }, stamina: 100 };
  for (const s of ['fire', 'ice', 'lightning', 'heal'] as const) {
    assert.equal(evaluateSkillAvailability(s, starterState).ready, false, `Pemula level 1 tidak boleh langsung pakai ${s}`);
  }
  assert.equal(evaluateSkillAvailability('fire', { unlockedTechs: ['api'], inventory: {}, stamina: 100 }).ready, false);
  assert.equal(evaluateSkillAvailability('fire', { unlockedTechs: ['api'], inventory: { kayu: 1 }, stamina: 100 }).ready, true);
  assert.equal(evaluateSkillAvailability('ice', { unlockedTechs: ['api', 'mesin-uap'], inventory: { pasir_silika: 2 }, stamina: 100 }).ready, true);
  assert.equal(evaluateSkillAvailability('lightning', { unlockedTechs: ['api', 'listrik'], inventory: { belut_listrik: 1 }, stamina: 100 }).ready, true);
  assert.equal(evaluateSkillAvailability('heal', { unlockedTechs: ['api'], inventory: { serat: 2 }, stamina: 100 }).ready, true);

  const originSave = resolveRespawnSavePoint(0, null);
  assert.deepEqual({ x: originSave.x, z: originSave.z, isHome: originSave.isHome }, { x: 0, z: 0, isHome: false });
  const homeSave = resolveRespawnSavePoint(2, { x: 24, z: -18 });
  assert.deepEqual({ x: homeSave.x, z: homeSave.z, isHome: homeSave.isHome }, { x: 24, z: -18, isHome: true });

  console.log('TECHONLINE FOUNDATION VERIFIED: All checks passed!');
}

runFoundationChecks();
