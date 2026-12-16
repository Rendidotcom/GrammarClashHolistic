import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  loadAccount,
  loadEconomy,
  setLocalStorePathForTesting,
  upsertAccount,
  upsertEconomy,
} from '../src/server/database.ts';
import { BGM_TRACKS, ProceduralBgmEngine } from '../src/services/proceduralBgmEngine.ts';
import { moderateChatMessage, sanitizeDisplayChatText } from '../src/utils/chatModeration.ts';
import { getAreaPalette, resolveVisualArea, type TimeOfDayPhase, type VisualAreaId } from '../src/components/worldEffects.ts';
import {
  CAVE_DUNGEON_POS,
  CAVE_PORTALS,
  computeWorldMetrics,
  isDangerMountainZone,
  isNearCaveDungeon,
  isNearCavePortal,
  isPeacefulVillageZone,
  resolveRespawnSavePoint,
  selectNextAutoTarget,
  selectNextCaveAutoTarget,
} from '../src/utils/worldMath.ts';
import {
  ACCESSORIES,
  CAVE_DEFINITIONS,
  computeAccessoryAttackBonus,
  computeEffectiveMaxHealth,
  computeTotalDefense,
  evaluateSkillAvailability,
  FISH_SPECIES,
  getCaveBossSpec,
  getRawItemSourceHint,
  HOME_BLUEPRINTS,
  isRangedWeapon,
  MAX_MINING_LEVEL,
  MINING_ORE_TIERS,
  miningLevelFromXp,
  RANDOM_ACCESSORY_FORGES,
  resolveCraftTargetForItem,
  rollCaveMiningYield,
  rollMiningYield,
  rollRandomCraftedAccessory,
  STORY_CHAPTERS,
  WILD_BEAST_SPECIES,
} from '../src/gameData.ts';

async function runFoundationChecks() {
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
        assert.ok(enter.sessionToken);
        const takeover = await fetch(base + '/api/auth/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'login',
            forceTakeover: true,
            personalId: 'VERIFY1',
            playerName: 'Verifier',
            accountSecret: secret,
          }),
        }).then((r) => r.json());
        assert.ok(takeover.sessionToken);
        assert.notEqual(takeover.sessionToken, enter.sessionToken);
        const staleLogout = await fetch(base + '/api/auth/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            sessionToken: enter.sessionToken,
            accountSecret: secret,
          }),
        });
        assert.equal(staleLogout.status, 200);
        const staleSync = await fetch(base + '/api/world/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Verifier',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
          }),
        });
        assert.equal(staleSync.status, 409);
        const currentSync = await fetch(base + '/api/world/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Verifier',
            accountSecret: secret,
            sessionToken: takeover.sessionToken,
          }),
        });
        assert.equal(currentSync.status, 200);
        enter.sessionToken = takeover.sessionToken;
        const badChat = await fetch(base + '/api/world/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Verifier',
            accountSecret: secret,
            sessionToken: takeover.sessionToken,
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
            sessionToken: takeover.sessionToken,
            text: 'Salam damai dari Desa Nusantara!',
            channel: 'dunia',
          }),
        });
        assert.equal(goodChat.status, 200);

        // Simulasi dua pemain Lv.3 & Lv.5 berdagang dan berkirim paket tanpa syarat level
        const secretP2 = 'foundation-check-secret-p2-9876543210';
        const enterP2 = await fetch(base + '/api/auth/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'login', personalId: 'VERIFY2', playerName: 'Lv5Buyer', accountSecret: secretP2 }),
        }).then((r) => r.json());
        assert.ok(enterP2.sessionToken);

        await fetch(base + '/api/world/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            level: 3,
            inventory: { kayu: 5, batu: 2 },
            profileSnapshot: { unlockedTechs: ['api'] },
          }),
        });
        await fetch(base + '/api/world/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            level: 5,
            inventory: { serat: 3 },
          }),
        });

        // 0. Uji sumber koin: klaim beasiswa level + tolak duplikat + tukar hasil survival
        const m1 = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'economy:claim_milestone',
            milestoneId: 'starter_perintis',
          }),
        }).then((r) => r.json());
        assert.equal(m1.ok, true);
        assert.equal(m1.economy.coins, 30);

        const m1Dup = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'economy:claim_milestone',
            milestoneId: 'starter_perintis',
          }),
        });
        assert.equal(m1Dup.status, 400);

        const m2 = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'economy:claim_milestone',
            milestoneId: 'capai_lv3',
          }),
        }).then((r) => r.json());
        assert.equal(m2.ok, true);
        assert.equal(m2.economy.coins, 70);

        const ex1 = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'economy:exchange_coins',
            offerId: 'kayu_pack',
            inventory: { kayu: 5, batu: 2 },
          }),
        }).then((r) => r.json());
        assert.equal(ex1.ok, true);
        assert.equal(ex1.economy.coins, 78);
        assert.equal(ex1.economy.inventory.kayu, 1);
        assert.ok(ex1.claimedMilestones.includes('starter_perintis'));
        assert.ok(ex1.claimedMilestones.includes('capai_lv3'));
        assert.equal(typeof ex1.economyProof, 'string');
        assert.equal(ex1.economyProof.length, 64);

        // Bukti koin palsu / lintas akun harus ditolak (saldo tetap 0)
        const tamperEnter = await fetch(base + '/api/auth/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'login',
            personalId: 'TAMPER1',
            playerName: 'TamperUser',
            accountSecret: 'tamper-check-secret-0123456789abc',
            economyRestore: {
              coins: 999999,
              claimedMilestones: ex1.claimedMilestones,
              economyProof: ex1.economyProof,
            },
          }),
        }).then((r) => r.json());
        const tamperSync = await fetch(base + '/api/world/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'TAMPER1',
            playerName: 'TamperUser',
            accountSecret: 'tamper-check-secret-0123456789abc',
            sessionToken: tamperEnter.sessionToken,
            economyRestore: {
              coins: 999999,
              claimedMilestones: ex1.claimedMilestones,
              economyProof: ex1.economyProof,
            },
          }),
        }).then((r) => r.json());
        assert.equal(tamperSync.economy.coins, 0);
        process.stdout.write('VERIFY1_PROOF:' + JSON.stringify({
          coins: ex1.economy.coins,
          claimedMilestones: ex1.claimedMilestones,
          economyProof: ex1.economyProof,
        }) + '\\n');

        // Pulihkan stok kayu VERIFY1 untuk pengujian dagang berikutnya
        await fetch(base + '/api/world/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            level: 3,
            inventory: { kayu: 5, batu: 2 },
            profileSnapshot: { unlockedTechs: ['api'] },
          }),
        });

        // 1. Kirim tawaran dagang gratis (0 koin) dari Lv.3 ke Lv.5 (case-insensitive ID)
        const tradeCreate = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'trade:create',
            targetPersonalId: 'verify2',
            item: 'kayu',
            quantity: 2,
            price: 0,
            inventory: { kayu: 5, batu: 2 },
          }),
        }).then((r) => r.json());
        assert.equal(tradeCreate.ok, true);
        assert.equal(tradeCreate.outgoingTradeOffers.length, 1);

        const syncP2 = await fetch(base + '/api/world/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            level: 5,
            inventory: { serat: 3 },
          }),
        }).then((r) => r.json());
        assert.equal(syncP2.tradeOffers.length, 1);
        assert.ok(syncP2.notices.some((n) => n.includes('mengajak berdagang')));
        const p1VisibleToP2 = (syncP2.players || []).find((p) => p.personalId === 'VERIFY1');
        assert.ok(p1VisibleToP2 && p1VisibleToP2.inventory && typeof p1VisibleToP2.coins === 'number');
        assert.equal(p1VisibleToP2.inventory.kayu, 5);

        const tradeAccept = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            action: 'trade:accept',
            offerId: syncP2.tradeOffers[0].id,
          }),
        }).then((r) => r.json());
        assert.equal(tradeAccept.ok, true);
        assert.equal(tradeAccept.economy.inventory.kayu, 2);
        const p1AfterAccept = (tradeAccept.players || []).find((p) => p.personalId === 'VERIFY1');
        assert.ok(p1AfterAccept && p1AfterAccept.inventory);
        assert.equal(p1AfterAccept.inventory.kayu, 3);

        // Pastikan pengirim menerima notifikasi diterima saat sync
        const syncP1AfterAccept = await fetch(base + '/api/world/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            level: 3,
          }),
        }).then((r) => r.json());
        assert.equal(syncP1AfterAccept.outgoingTradeOffers.length, 0);
        assert.ok(syncP1AfterAccept.notices.some((n) => n.includes('MENERIMA')));

        // 1a. Uji tawaran berbayar saat pembeli 0 koin -> tawaran TIDAK hilang, lalu berhasil setelah klaim koin
        const paidOffer = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'trade:create',
            targetPersonalId: 'VERIFY2',
            item: 'batu',
            quantity: 1,
            price: 15,
          }),
        }).then((r) => r.json());
        assert.equal(paidOffer.ok, true);

        const syncP2Paid = await fetch(base + '/api/world/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            level: 5,
          }),
        }).then((r) => r.json());
        assert.equal(syncP2Paid.tradeOffers.length, 1);

        const failNoCoins = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            action: 'trade:accept',
            offerId: syncP2Paid.tradeOffers[0].id,
          }),
        });
        assert.equal(failNoCoins.status, 400);
        const failBody = await failNoCoins.json();
        assert.equal(failBody.tradeOffers.length, 1);

        // VERIFY2 klaim modal awal (+30 koin) lalu terima tawaran dagang 15 koin
        const p2Starter = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            action: 'economy:claim_milestone',
            milestoneId: 'starter_perintis',
          }),
        }).then((r) => r.json());
        assert.equal(p2Starter.ok, true);
        assert.equal(p2Starter.economy.coins, 30);

        const paidAcceptOk = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            action: 'trade:accept',
            offerId: syncP2Paid.tradeOffers[0].id,
          }),
        }).then((r) => r.json());
        assert.equal(paidAcceptOk.ok, true);
        assert.equal(paidAcceptOk.economy.coins, 15);
        assert.equal(paidAcceptOk.economy.inventory.batu, 1);

        // 1b. Uji pembatalan tawaran dagang (trade:cancel) dan notifikasi ke penerima
        const tradeCreateCancel = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'trade:create',
            targetPersonalId: 'VERIFY2',
            item: 'batu',
            quantity: 1,
            price: 10,
          }),
        }).then((r) => r.json());
        assert.equal(tradeCreateCancel.outgoingTradeOffers.length, 1);
        const cancelRes = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'trade:cancel',
            offerId: tradeCreateCancel.outgoingTradeOffers[0].id,
          }),
        }).then((r) => r.json());
        assert.equal(cancelRes.ok, true);
        assert.equal(cancelRes.outgoingTradeOffers.length, 0);

        const syncP2AfterCancel = await fetch(base + '/api/world/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            level: 5,
          }),
        }).then((r) => r.json());
        assert.equal(syncP2AfterCancel.tradeOffers.length, 0);
        assert.ok(syncP2AfterCancel.notices.some((n) => n.includes('membatalkan')));

        // 1c. Uji penolakan tawaran dagang (trade:decline) dan notifikasi ke pengirim
        const tradeCreateDecline = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'trade:create',
            targetPersonalId: 'VERIFY2',
            item: 'batu',
            quantity: 1,
            price: 5,
          }),
        }).then((r) => r.json());
        assert.equal(tradeCreateDecline.outgoingTradeOffers.length, 1);
        const declineRes = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            action: 'trade:decline',
            offerId: tradeCreateDecline.outgoingTradeOffers[0].id,
          }),
        }).then((r) => r.json());
        assert.equal(declineRes.ok, true);
        assert.equal(declineRes.tradeOffers.length, 0);

        const syncP1AfterDecline = await fetch(base + '/api/world/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            level: 3,
          }),
        }).then((r) => r.json());
        assert.equal(syncP1AfterDecline.outgoingTradeOffers.length, 0);
        assert.ok(syncP1AfterDecline.notices.some((n) => n.includes('menolak tawaran')));

        // 2. Kirim paket dari Lv.5 ke Lv.3 lalu klaim
        const parcelSend = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            action: 'post:send',
            targetPersonalId: 'verify1',
            item: 'serat',
            quantity: 2,
            message: 'Hadiah',
            inventory: { kayu: 2, batu: 1, serat: 3 },
          }),
        }).then((r) => r.json());
        assert.equal(parcelSend.ok, true);

        const syncP1 = await fetch(base + '/api/world/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            level: 3,
          }),
        }).then((r) => r.json());
        assert.equal(syncP1.parcels.length, 1);
        assert.equal(syncP1.economy.coins, 93);
        assert.ok(syncP1.notices.some((n) => n.includes('Paket masuk')));

        const parcelClaim = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'post:claim',
            parcelId: syncP1.parcels[0].id,
          }),
        }).then((r) => r.json());
        assert.equal(parcelClaim.ok, true);
        assert.equal(parcelClaim.economy.inventory.serat, 2);

        // 2b. Perdagangan & Bursa bebas kuota jumlah (> 99 dan > 999)
        for (let step = 0; step < 50; step += 1) {
          await fetch(base + '/api/world/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              personalId: 'VERIFY2',
              playerName: 'Lv5Buyer',
              accountSecret: secretP2,
              sessionToken: enterP2.sessionToken,
              level: 5,
              inventory: { kayu: (step + 1) * 24, batu: 1, serat: 1 },
            }),
          });
        }
        const bulkList = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            action: 'market:list',
            item: 'kayu',
            quantity: 1020,
            pricePerUnit: 2,
          }),
        }).then((r) => r.json());
        assert.equal(bulkList.ok, true, 'Listing Bursa > 999 unit harus diperbolehkan jika stok mencukupi');
        assert.ok(bulkList.marketListings.some((l) => l.item === 'kayu' && l.quantity === 1020));

        const bulkOffer = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            action: 'trade:create',
            targetPersonalId: 'verify1',
            item: 'kayu',
            quantity: 150,
            price: 300,
          }),
        }).then((r) => r.json());
        assert.equal(bulkOffer.ok, true, 'Tawaran barter > 99 unit harus diperbolehkan jika stok mencukupi');
        assert.ok(bulkOffer.outgoingTradeOffers.some((o) => o.quantity === 150));

        // 3. Regresi lintas perangkat & resume antar-tab
        const devASecret = 'device-a-secret-0123456789abcdef';
        const devBSecret = 'device-b-secret-fedcba9876543210';
        const enterA = await fetch(base + '/api/auth/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'login', personalId: 'MULTIDEV1', playerName: 'DevA', accountSecret: devASecret }),
        }).then((r) => r.json());
        assert.equal(enterA.ok, true);
        const syncA = await fetch(base + '/api/world/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'MULTIDEV1',
            playerName: 'DevA',
            accountSecret: devASecret,
            sessionToken: enterA.sessionToken,
          }),
        });
        assert.equal(syncA.status, 200);

        // Tab lain yang berbagi secret tidak boleh auto-resume diam-diam tanpa previousSessionToken
        const staleTabResume = await fetch(base + '/api/auth/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'resume', personalId: 'MULTIDEV1', playerName: 'DevA', accountSecret: devASecret }),
        });
        assert.equal(staleTabResume.status, 409);

        // Refresh F5 di tab yang sama dengan previousSessionToken harus mulus
        const sameTabRefresh = await fetch(base + '/api/auth/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'resume',
            personalId: 'MULTIDEV1',
            playerName: 'DevA',
            accountSecret: devASecret,
            previousSessionToken: enterA.sessionToken,
          }),
        }).then((r) => r.json());
        assert.equal(sameTabRefresh.ok, true);

        // Perangkat B mencoba masuk -> ditolak 409 dengan canTakeover: true
        const devBBlocked = await fetch(base + '/api/auth/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'login', personalId: 'MULTIDEV1', playerName: 'DevB', accountSecret: devBSecret }),
        });
        assert.equal(devBBlocked.status, 409);
        const devBBlockedJson = await devBBlocked.json();
        assert.equal(devBBlockedJson.canTakeover, true);

        // Perangkat B ambil alih secara eksplisit (forceTakeover: true) -> sukses
        const devBTakeover = await fetch(base + '/api/auth/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'login',
            personalId: 'MULTIDEV1',
            playerName: 'DevB',
            accountSecret: devBSecret,
            forceTakeover: true,
          }),
        }).then((r) => r.json());
        assert.equal(devBTakeover.ok, true);

        // Sesi lama Perangkat A tidak boleh lagi sync / transaksi (ditolak 403/409, cegah ping-pong)
        const oldASync = await fetch(base + '/api/world/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'MULTIDEV1',
            playerName: 'DevA',
            accountSecret: devASecret,
            sessionToken: sameTabRefresh.sessionToken,
          }),
        });
        assert.ok(oldASync.status === 403 || oldASync.status === 409);

        const oldAAction = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'MULTIDEV1',
            playerName: 'DevA',
            accountSecret: devASecret,
            sessionToken: sameTabRefresh.sessionToken,
            action: 'economy:claim_milestone',
            milestoneId: 'starter_perintis',
          }),
        });
        assert.ok(oldAAction.status === 403 || oldAAction.status === 409);

        // 4. Galeri Ikan Buruan: Pajang -> Suka (1x per akun) -> Donasi -> Jual ke Kurator & Balai Lelang Escrow
        await fetch(base + '/api/world/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            level: 4,
            inventory: { kayu: 3, koi_kristal: 1, belut_listrik: 1 },
          }),
        });
        const exhibitRes = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'gallery:exhibit',
            fishId: 'koi_kristal',
            caption: 'Tangkapan Danau Purba',
          }),
        }).then((r) => r.json());
        assert.equal(exhibitRes.ok, true);
        assert.equal(exhibitRes.fishExhibits.length, 1);
        const exhibitId = exhibitRes.fishExhibits[0].id;

        const likeRes = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            action: 'gallery:like',
            exhibitId,
          }),
        }).then((r) => r.json());
        assert.equal(likeRes.ok, true);
        assert.equal(likeRes.fishExhibits[0].likes.length, 1);

        const donateRes = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            action: 'gallery:donate',
            exhibitId,
            amount: 5,
          }),
        }).then((r) => r.json());
        assert.equal(donateRes.ok, true);
        assert.equal(donateRes.fishExhibits[0].donationsTotal, 5);
        assert.equal(donateRes.economy.coins, 10);

        const curatorSell = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'gallery:curate_sell',
            exhibitId,
          }),
        }).then((r) => r.json());
        assert.equal(curatorSell.ok, true);
        assert.equal(curatorSell.fishExhibits.length, 0);
        // Koi Kristal (95) + 1 Like (+4) = +99 koin di atas saldo sebelumnya
        assert.ok(curatorSell.economy.coins >= 197);

        // Lelang ikan unik dengan escrow + refund otomatis saat tersalip penawar lain
        const aucCreate = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'auction:create',
            fishId: 'belut_listrik',
            startingPrice: 6,
            durationMinutes: 2,
          }),
        }).then((r) => r.json());
        assert.equal(aucCreate.ok, true);
        assert.equal(aucCreate.fishAuctions.length, 1);
        const aucId = aucCreate.fishAuctions[0].id;

        const bidP2 = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            action: 'auction:bid',
            auctionId: aucId,
            amount: 6,
          }),
        }).then((r) => r.json());
        assert.equal(bidP2.ok, true);
        assert.equal(bidP2.economy.coins, 4);
        assert.equal(bidP2.fishAuctions[0].highestBidderId, 'VERIFY2');

        // Penjual belum boleh membatalkan saat sudah ada penawar
        const cancelBlocked = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'auction:settle',
            auctionId: aucId,
          }),
        });
        assert.equal(cancelBlocked.status, 400);

        // 5. Kelompok Co-op Gua Atap (Lv.1-10): Buat -> Gabung -> Persetujuan Drop -> Bagi Otomatis
        const partyCreate = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'party:create',
            name: 'Tim Gua Atap',
            lootMode: 'approval',
            raidLevel: 3,
          }),
        }).then((r) => r.json());
        assert.equal(partyCreate.ok, true);
        assert.equal(partyCreate.party.lootMode, 'approval');
        assert.equal(partyCreate.party.raidLevel, 3);

        const partyJoin = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            action: 'party:join',
            partyId: partyCreate.party.id,
          }),
        }).then((r) => r.json());
        assert.equal(partyJoin.ok, true);
        assert.equal(partyJoin.party.memberIds.length, 2);

        const bossDmg = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'boss:damage',
            caveId: 'gua_atap',
            bossLevel: 3,
            damage: 120,
          }),
        }).then((r) => r.json());
        assert.equal(bossDmg.ok, true);
        assert.ok(bossDmg.raidBoss && bossDmg.raidBoss.hp < bossDmg.raidBoss.maxHp);

        const bossDefeatApproval = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'boss:defeat',
            caveId: 'gua_atap',
            bossLevel: 3,
          }),
        }).then((r) => r.json());
        assert.equal(bossDefeatApproval.ok, true);
        assert.ok(bossDefeatApproval.party.pendingLoot.length >= 1);

        const pendingDrop = bossDefeatApproval.party.pendingLoot[0];
        const approveDrop = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'party:approve_loot',
            lootId: pendingDrop.id,
            recipientId: 'VERIFY2',
          }),
        }).then((r) => r.json());
        assert.equal(approveDrop.ok, true);
        assert.equal(approveDrop.party.pendingLoot.length, bossDefeatApproval.party.pendingLoot.length - 1);

        // Ubah ke Bagi Otomatis & kalahkan Bos Lv.4
        const switchAuto = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY1',
            playerName: 'Lv3Seller',
            accountSecret: secret,
            sessionToken: enter.sessionToken,
            action: 'party:set_loot_mode',
            lootMode: 'auto',
            raidLevel: 4,
          }),
        }).then((r) => r.json());
        assert.equal(switchAuto.ok, true);
        assert.equal(switchAuto.party.lootMode, 'auto');
        assert.equal(switchAuto.party.raidLevel, 4);

        const bossDefeatAuto = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'VERIFY2',
            playerName: 'Lv5Buyer',
            accountSecret: secretP2,
            sessionToken: enterP2.sessionToken,
            action: 'boss:defeat',
            caveId: 'gua_atap',
            bossLevel: 4,
          }),
        }).then((r) => r.json());
        assert.equal(bossDefeatAuto.ok, true);
      } finally {
        server.close();
      }
      `,
    ],
    { cwd: rootDir, encoding: 'utf8' },
  );

  // 2b. Uji pemulihan koin sah pada cold-start serverless worker terpisah
  const verifyApiOut = execFileSync(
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
        const s = 'restore-check-secret-0123456789ab';
        const e = await fetch(base + '/api/auth/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'login', personalId: 'COLDCOIN1', playerName: 'ColdCoin', accountSecret: s }),
        }).then((r) => r.json());
        const claimed = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'COLDCOIN1',
            playerName: 'ColdCoin',
            accountSecret: s,
            sessionToken: e.sessionToken,
            action: 'economy:claim_milestone',
            milestoneId: 'starter_perintis',
          }),
        }).then((r) => r.json());
        assert.equal(claimed.economy.coins, 30);
        assert.equal(claimed.economyProof.length, 64);
        process.stdout.write(JSON.stringify({
          coins: claimed.economy.coins,
          claimedMilestones: claimed.claimedMilestones,
          economyProof: claimed.economyProof,
        }));
      } finally {
        server.close();
      }
      `,
    ],
    { cwd: rootDir, encoding: 'utf8' },
  );
  const coldProof = JSON.parse(verifyApiOut.trim()) as {
    coins: number;
    claimedMilestones: string[];
    economyProof: string;
  };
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
        const proof = JSON.parse(process.argv[1]);
        const s = 'restore-check-secret-0123456789ab';
        const enterCold = await fetch(base + '/api/auth/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'login',
            personalId: 'COLDCOIN1',
            playerName: 'ColdCoin',
            accountSecret: s,
            economyRestore: proof,
          }),
        }).then((r) => r.json());
        assert.equal(enterCold.economy?.coins, 30);
        const dupClaim = await fetch(base + '/api/world/economy-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: 'COLDCOIN1',
            playerName: 'ColdCoin',
            accountSecret: s,
            sessionToken: enterCold.sessionToken,
            action: 'economy:claim_milestone',
            milestoneId: 'starter_perintis',
          }),
        });
        assert.equal(dupClaim.status, 400);
      } finally {
        server.close();
      }
      `,
      JSON.stringify(coldProof),
    ],
    { cwd: rootDir, stdio: 'inherit' },
  );

  // 2c. Kontrak Penyimpanan Disk Lokal Tahan Restart (tanpa PostgreSQL)
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'techonline-db-'));
  const tmpDbFile = path.join(tmpDir, 'world.json');
  try {
    setLocalStorePathForTesting(tmpDbFile);
    await upsertAccount({
      personalId: 'COIN_PERSIST_1',
      playerName: 'CoinTester',
      secretHash: 'test-secret-hash-1234567890abcdef',
      pinSalt: null,
      pinHash: null,
      profileSnapshot: { level: 4, _claimedMilestones: ['starter_perintis'] },
    });
    await upsertEconomy('COIN_PERSIST_1', 'CoinTester', {
      coins: 250,
      inventory: { kayu: 7 },
    });

    // Simulasikan restart server: reset cache in-memory & muat ulang dari berkas yang sama
    setLocalStorePathForTesting(tmpDbFile);
    const reloadedEco = await loadEconomy('COIN_PERSIST_1');
    assert.ok(reloadedEco, 'Ekonomi harus termuat kembali setelah restart');
    assert.equal(reloadedEco.coins, 250);
    assert.equal(reloadedEco.inventory.kayu, 7);

    const reloadedAcc = await loadAccount('COIN_PERSIST_1');
    assert.ok(reloadedAcc, 'Akun harus termuat kembali setelah restart');
    assert.equal(reloadedAcc.playerName, 'CoinTester');
    assert.deepEqual(reloadedAcc.profileSnapshot._claimedMilestones, ['starter_perintis']);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // 3. Kontrak Musik BGM Prosedural (10 track, melodi seruling, ketegangan tenang/wajar)
  const trackList = Object.values(BGM_TRACKS);
  assert.equal(trackList.length, 10, 'Harus terdapat tepat 10 track BGM');
  for (const track of trackList) {
    assert.equal(track.leadInstrument, 'seruling', `Lead instrument ${track.id} harus seruling`);
  }
  assert.ok(BGM_TRACKS.pertempuran.bpm <= 115, 'BPM pertempuran harus terkendali');
  assert.ok(BGM_TRACKS.pertempuran_boss.bpm <= 122, 'BPM boss harus terkendali');

  // 4. Kontrak Moderasi Obrolan 5 Aturan (Ramah Anak, Sunda, Anti-False Positive, Link/Phishing/PII)
  for (const unsafe of [
    'fuck',
    'ngentot',
    'f u c k',
    'ng3nt0t',
    'k0nt0l',
    'kon tol',
    'bang sat',
    'anak haram',
    'mati aja lu',
    'gue doxing lu',
    'dasar kafir',
    'cek https://scam.com sekarang',
    'g00gle . com',
    'contoh(.)com',
    'join discord.gg/abc',
    'kirim otp atau password',
    'wa gw 0812-3456-7890',
    'email saya test@mail.com',
  ]) {
    const res = moderateChatMessage(unsafe);
    assert.equal(res.keputusan, 'BLOKIR', `Harus BLOKIR: ${unsafe}`);
    assert.equal(res.allowed, false, `allowed harus false untuk: ${unsafe}`);
  }
  const censoredPlayful = moderateChatMessage('wkwk anjir kalah lagi');
  assert.equal(censoredPlayful.keputusan, 'SENSOR');
  assert.equal(censoredPlayful.pesan_bersih, 'wkwk *** kalah lagi');
  assert.equal(censoredPlayful.allowed, true);

  const censoredSunda = moderateChatMessage('cicing sia ulah ribut');
  assert.equal(censoredSunda.keputusan, 'SENSOR');
  assert.ok(censoredSunda.pesan_bersih.includes('***'));

  const censoredSpaced = moderateChatMessage('a.n.j.i.n.g kalah mulu');
  assert.equal(censoredSpaced.keputusan, 'SENSOR');
  assert.ok(censoredSpaced.pesan_bersih.includes('***'));

  for (const safe of [
    'Alat pancing ini berfungsi dengan baik.',
    'Ayo memancing ikan di pantai saat senja, santai saja!',
    'Kasus asuransi dan asumsi analisis bangunan desa sudah siap.',
    'Siapa mau berburu babi hutan atau lihat hewan monyet di hutan?',
    'Keren gila pemandangan gunung Nusantara malam ini!',
  ]) {
    const res = moderateChatMessage(safe);
    assert.equal(res.keputusan, 'AMAN', `Tidak boleh memblokir/menyensor kata aman: ${safe}`);
    assert.equal(res.allowed, true);
  }
  assert.ok(sanitizeDisplayChatText('ngentot').includes('disaring'));
  assert.equal(sanitizeDisplayChatText('wkwk anjir kalah lagi'), 'wkwk *** kalah lagi');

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
  const palDark = getAreaPalette('desa', 'day', 'kegelapan');
  const palModern = getAreaPalette('desa', 'day', 'mutakhir');
  assert.notEqual(palDark.skyZenith, palModern.skyZenith);
  assert.ok(palDark.fogDensity > palModern.fogDensity);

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

  // 7. Kontrak Auto Kumpul, Auto Gali, Auto Berburu & Auto Semua (Alam Bebas + Dalam Gua)
  const sampleNodes = [
    { id: 'n-collected', wx: 1, wz: 1, collected: true },
    { id: 'n-near', wx: 6, wz: 0, collected: false },
    { id: 'n-far', wx: 30, wz: 0, collected: false },
  ];
  const sampleAnimals = [
    { id: 'a-dead', wx: 2, wz: 0, health: 0, isAggro: true },
    { id: 'a-far', wx: 25, wz: 0, health: 40, isAggro: false },
    { id: 'a-aggro', wx: 10, wz: 0, health: 35, isAggro: true },
  ];
  assert.equal(selectNextAutoTarget('manual', 0, 0, 160, sampleNodes, sampleAnimals), null);
  assert.equal(selectNextAutoTarget('gather', 0, 0, 160, sampleNodes, sampleAnimals)?.id, 'n-near');
  assert.equal(selectNextAutoTarget('hunt', 0, 0, 160, sampleNodes, sampleAnimals)?.id, 'a-aggro');
  assert.equal(selectNextAutoTarget('mine', 0, 0, 160, sampleNodes, sampleAnimals), null);
  // Saat mode 'all' dan ada hewan aggro dalam <=12m, dahulukan hewan aggro
  assert.equal(selectNextAutoTarget('all', 0, 0, 160, sampleNodes, sampleAnimals)?.id, 'a-aggro');
  // Saat hewan tidak aggro & jauh, mode 'all' memilih sumber daya terdekat
  const calmAnimals = [{ id: 'a-calm', wx: 20, wz: 0, health: 40, isAggro: false }];
  assert.equal(selectNextAutoTarget('all', 0, 0, 160, sampleNodes, calmAnimals)?.id, 'n-near');
  // Saat semua sumber daya sudah dikumpulkan, mode 'gather' mengembalikan null tanpa crash
  assert.equal(
    selectNextAutoTarget('gather', 0, 0, 160, [{ id: 'n1', wx: 2, wz: 2, collected: true }], calmAnimals),
    null,
  );

  // Dalam Gua Dungeon: Auto Gali, Auto Berburu (monster & bos), serta Auto Semua
  const caveOres = [
    { id: 'ore-used', wx: 1, wz: 1, collected: true },
    { id: 'ore-near', wx: 4, wz: 0, collected: false },
  ];
  const caveBeasts = [
    { id: 'mob-dead', wx: 2, wz: 0, health: 0, isAggro: true },
    { id: 'mob-aggro', wx: 6, wz: 0, health: 40, isAggro: true },
  ];
  const caveBoss = { wx: 0, wz: -6.5, health: 400 };
  assert.equal(selectNextCaveAutoTarget('manual', 0, 0, caveOres, caveBeasts, caveBoss), null);
  assert.equal(selectNextCaveAutoTarget('gather', 0, 0, caveOres, caveBeasts, caveBoss), null);
  const caveMine = selectNextCaveAutoTarget('mine', 0, 0, caveOres, caveBeasts, caveBoss);
  assert.equal(caveMine?.kind === 'ore' ? caveMine.id : null, 'ore-near');
  const caveHunt = selectNextCaveAutoTarget('hunt', 0, 0, caveOres, caveBeasts, caveBoss);
  assert.equal(caveHunt?.kind === 'beast' ? caveHunt.id : null, 'mob-aggro');
  const caveHuntBossOnly = selectNextCaveAutoTarget('hunt', 0, 0, caveOres, [], caveBoss);
  assert.equal(caveHuntBossOnly?.kind, 'boss');
  const caveAllAggro = selectNextCaveAutoTarget('all', 0, 0, caveOres, caveBeasts, caveBoss);
  assert.equal(caveAllAggro?.kind, 'beast');
  const caveAllOreOnly = selectNextCaveAutoTarget('all', 0, 0, caveOres, [], null);
  assert.equal(caveAllOreOnly?.kind === 'ore' ? caveAllOreOnly.id : null, 'ore-near');

  // 8. Kontrak Gua Tambang, Skill Menambang Bertingkat, 5 Tingkatan Rumah & Alur Cerita Kejutan
  assert.equal(isNearCaveDungeon(CAVE_DUNGEON_POS.wx, CAVE_DUNGEON_POS.wz, 160), true);
  assert.equal(isNearCaveDungeon(0, 0, 160), false);
  assert.ok(MAX_MINING_LEVEL >= 5);
  assert.equal(miningLevelFromXp(0), 1);
  assert.ok(miningLevelFromXp(500) >= 5);

  // Lv.1 tidak pernah dapat berlian/perak, Lv.5 membuka berlian pada pool hasil tambang
  for (let i = 0; i < 15; i += 1) {
    const r1 = rollMiningYield(1, 'tangan', true);
    assert.ok(r1.drops.every((d) => d.itemId !== 'berlian' && d.itemId !== 'perak'));
  }
  const r5 = rollMiningYield(5, 'beliung_besi', true);
  assert.ok(r5.unlockedPoolNames.some((n) => n.toLowerCase().includes('berlian')));
  assert.ok(MINING_ORE_TIERS.some((t) => t.itemId === 'perak' && t.requiredMiningLevel === 3));
  assert.ok(MINING_ORE_TIERS.some((t) => t.itemId === 'berlian' && t.requiredMiningLevel === 5));

  assert.equal(HOME_BLUEPRINTS.length, 5);
  assert.ok(HOME_BLUEPRINTS[0].name.toLowerCase().includes('tikar'));
  assert.ok(HOME_BLUEPRINTS[3].name.toLowerCase().includes('ruko'));
  assert.ok(HOME_BLUEPRINTS[4].name.toLowerCase().includes('toko online'));

  assert.ok(STORY_CHAPTERS.length >= 6);
  for (const ch of STORY_CHAPTERS) {
    assert.equal(ch.choices.length, 2);
    for (const c of ch.choices) {
      assert.equal(c.rewardCoins, undefined, `Story ${ch.id} tidak boleh memberi rewardCoins client-only`);
    }
  }

  // 9. Kontrak 5 Gua Nusantara, Tambang Khusus Gua, Asesoris Penambah HP & Bos Lv.1-10
  assert.equal(CAVE_PORTALS.length, 5);
  assert.equal(CAVE_DEFINITIONS.length, 5);
  assert.equal(isNearCavePortal(0, 0, 160), null, 'Alam bebas Desa Damai bukan portal gua');
  for (const portal of CAVE_PORTALS) {
    assert.equal(isNearCavePortal(portal.wx, portal.wz, 160)?.id, portal.id);
  }
  const teras = CAVE_DEFINITIONS.find((c) => c.id === 'gua_teras');
  const pintu = CAVE_DEFINITIONS.find((c) => c.id === 'gua_pintu');
  const pawon = CAVE_DEFINITIONS.find((c) => c.id === 'gua_pawon');
  const pindul = CAVE_DEFINITIONS.find((c) => c.id === 'gua_pindul');
  const atap = CAVE_DEFINITIONS.find((c) => c.id === 'gua_atap');
  assert.ok(teras && teras.allowedOres.includes('bijih_besi') && teras.allowedOres.includes('batu_bara'));
  assert.ok(pintu && pintu.allowedOres.includes('perak') && pintu.allowedOres.includes('bijih_tembaga'));
  assert.ok(pawon && pawon.aggressiveMonsters && pawon.allowedOres.includes('bijih_emas'));
  assert.ok(pindul && pindul.hasBoss);
  assert.ok(atap && atap.coopBoss);

  for (let i = 0; i < 12; i += 1) {
    const tRoll = rollCaveMiningYield('gua_teras', 1, 'tangan');
    assert.ok(tRoll.drops.every((d) => teras.allowedOres.includes(d.itemId)));
    const pRoll = rollCaveMiningYield('gua_pintu', 1, 'beliung_besi');
    assert.ok(pRoll.drops.every((d) => pintu.allowedOres.includes(d.itemId)));
  }

  // Asesoris & pakaian menambah HP Maks, DEF, ATK, serta Tempa Asesoris Acak
  assert.ok(ACCESSORIES.length >= 9);
  assert.ok(RANDOM_ACCESSORY_FORGES.length >= 3);
  const rolledSample = rollRandomCraftedAccessory('tempa_acak_rimba');
  assert.ok(rolledSample.accessory.id !== 'tanpa-asesoris');
  assert.ok(rolledSample.roll.hpBonus > 0 || rolledSample.roll.defenseBonus > 0 || rolledSample.roll.attackBonus > 0);
  const customRolls = {
    [rolledSample.accessory.id]: {
      hpBonus: 55,
      defenseBonus: 7,
      attackBonus: 9,
      focus: 'hybrid' as const,
      rarity: 'Langka' as const,
    },
  };
  assert.equal(computeEffectiveMaxHealth('kain-lusuh', 'tanpa-asesoris'), 100);
  assert.ok(computeEffectiveMaxHealth('pakaian-rami', 'jimat_giok') > 150);
  assert.ok(
    computeEffectiveMaxHealth('kain-lusuh', rolledSample.accessory.id, customRolls) >=
      computeEffectiveMaxHealth('kain-lusuh', rolledSample.accessory.id) + 55,
  );
  assert.ok(
    computeTotalDefense('kain-lusuh', rolledSample.accessory.id, customRolls) >=
      computeTotalDefense('kain-lusuh', rolledSample.accessory.id) + 7,
  );
  assert.ok(
    computeAccessoryAttackBonus(rolledSample.accessory.id, customRolls) >=
      computeAccessoryAttackBonus(rolledSample.accessory.id) + 9,
  );
  assert.ok(computeTotalDefense('zirah-baja', 'sabuk_kristal') > 30);
  assert.ok(computeAccessoryAttackBonus('inti_nusantara') > 0);
  assert.equal(isRangedWeapon('senapan-uap'), true);
  assert.equal(isRangedWeapon('pedang-tajam'), false);

  // Bos Gua Pindul & Bos Gua Atap Lv.1-10
  const bosPindul = getCaveBossSpec('gua_pindul');
  assert.ok(bosPindul && bosPindul.drops.some((d) => d.itemId === 'inti_kristal_gua'));
  const bosAtap1 = getCaveBossSpec('gua_atap', 1);
  const bosAtap10 = getCaveBossSpec('gua_atap', 10);
  assert.ok(bosAtap1 && bosAtap10 && bosAtap10.maxHealth > bosAtap1.maxHealth);
  assert.equal(bosAtap10.level, 10);

  // Navigasi langsung klik bahan -> tempa resep terkait
  const besiTarget = resolveCraftTargetForItem('besi_tempa', ['metalurgi']);
  assert.ok(besiTarget && besiTarget.targetId === 'smelt-besi' && besiTarget.filter === 'olahan');
  const bajaTarget = resolveCraftTargetForItem('baja', ['mesin-uap']);
  assert.ok(bajaTarget && bajaTarget.targetId === 'smelt-baja' && bajaTarget.filter === 'olahan');
  assert.equal(resolveCraftTargetForItem('bijih_besi', ['metalurgi']), null);
  assert.ok(getRawItemSourceHint('bijih_besi').toLowerCase().includes('gua'));

  console.log('TECHONLINE FOUNDATION VERIFIED: All checks passed!');
}

void runFoundationChecks();
