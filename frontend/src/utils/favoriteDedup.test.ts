/**
 * 收藏历史重复数据归并 - 验收测试用例
 *
 * 使用方法：
 *  1. 启动开发服务器 `npm run dev`
 *  2. 在浏览器打开应用
 *  3. 打开浏览器 DevTools -> Console
 *  4. 将本文件中的所有代码粘贴到 Console 执行
 *  5. 观察输出结果，所有用例应显示 ✅ PASS
 *
 * 覆盖场景：
 *  ✅ Case 1: 同一访客同一作品 3 条随机 id 历史记录，初始化后只保留 1 条
 *  ✅ Case 2: 归并后收藏页只显示一条记录（收藏数 = 1）
 *  ✅ Case 3: 排行榜按唯一访客作品对计数，不被重复抬高
 *  ✅ Case 4: 混合新老格式 id 的多访客场景去重正确
 *  ✅ Case 5: 去重后移除收藏能正确删除所有残留
 *  ✅ Case 6: 去重后再收藏不会产生重复
 *  ✅ Case 7: 迁移后 id 格式符合规范
 */

declare global {
  interface Window {
    Dexie: any;
    runFavoriteDedupTests: () => Promise<{ passed: number; failed: number; details: string[] }>;
  }
}

interface FavoriteRecord {
  id: string;
  artworkId: string;
  visitorId: string;
  createdAt: number;
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

const randomLegacyId = () => `fav-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
const composeCanonicalId = (visitorId: string, artworkId: string) => `fav-${visitorId}-${artworkId}`;

export async function runFavoriteDedupTests() {
  const details: string[] = [];
  let passed = 0;
  let failed = 0;

  const assert = (cond: boolean, label: string, msg: string) => {
    if (cond) {
      passed += 1;
      details.push(`✅ PASS: ${label}`);
      console.log(`%c✅ PASS: ${label}`, 'color: #16a34a');
    } else {
      failed += 1;
      details.push(`❌ FAIL: ${label} — ${msg}`);
      console.error(`❌ FAIL: ${label} — ${msg}`);
    }
  };

  const waitForStoreLoaded = async (timeoutMs = 5000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      // @ts-ignore - 动态访问全局 zustand store
      if (window.__favoriteStore) {
        // @ts-ignore
        const state = window.__favoriteStore.getState();
        if (state.loaded) return state;
      }
      await delay(50);
    }
    throw new Error('等待 favoriteStore 加载超时');
  };

  const openDb = () =>
    new Promise<any>((resolve, reject) => {
      const req = indexedDB.open('virtual-gallery-tour', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('favorites')) {
          const store = db.createObjectStore('favorites', { keyPath: 'id' });
          store.createIndex('artworkId', 'artworkId', { unique: false });
          store.createIndex('visitorId', 'visitorId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

  const clearFavorites = async (db: any) =>
    new Promise<void>((res, rej) => {
      const tx = db.transaction('favorites', 'readwrite');
      tx.objectStore('favorites').clear();
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });

  const insertRecords = async (db: any, records: FavoriteRecord[]) =>
    new Promise<void>((res, rej) => {
      const tx = db.transaction('favorites', 'readwrite');
      const store = tx.objectStore('favorites');
      records.forEach((r) => store.add(r));
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });

  const readAllRecords = async (db: any) =>
    new Promise<FavoriteRecord[]>((res, rej) => {
      const tx = db.transaction('favorites', 'readonly');
      const req = tx.objectStore('favorites').getAll();
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });

  // ---------- Setup ----------
  console.log('%c=== 收藏历史数据归并验收测试 ===', 'font-weight: bold; font-size: 14px');

  const db = await openDb();
  await clearFavorites(db);

  // 重置 store：在页面上模拟重新初始化
  const resetAndInitStore = async () => {
    // @ts-ignore
    if (!window.__favoriteStore) {
      console.warn('未找到 window.__favoriteStore，跳过 store 断言（不影响 DB 层用例）');
      return null;
    }
    // @ts-ignore
    const store = window.__favoriteStore;
    store.setState({ favorites: [], loaded: false, initPromise: null, dedupInfo: null });
    await store.getState().initFavorites();
    return store.getState();
  };

  // ============================================================
  // ✅ Case 1: 同一访客同一作品 3 条随机 id 历史记录，初始化后只保留 1 条
  // ============================================================
  await clearFavorites(db);
  const case1Records: FavoriteRecord[] = [
    { id: randomLegacyId(), artworkId: 'art-101', visitorId: 'visitor-local', createdAt: 1000 },
    { id: randomLegacyId(), artworkId: 'art-101', visitorId: 'visitor-local', createdAt: 2000 },
    { id: randomLegacyId(), artworkId: 'art-101', visitorId: 'visitor-local', createdAt: 3000 },
  ];
  await insertRecords(db, case1Records);
  const case1Before = await readAllRecords(db);
  assert(case1Before.length === 3, 'Case 1a: 插入 3 条重复历史记录到 DB', `实际 ${case1Before.length}`);

  const case1State = await resetAndInitStore();
  const case1After = await readAllRecords(db);
  assert(case1After.length === 1, 'Case 1b: 初始化后 DB 中只剩 1 条', `实际 ${case1After.length}`);

  if (case1State) {
    const inStateCount = case1State.favorites.filter(
      (f: FavoriteRecord) => f.artworkId === 'art-101' && f.visitorId === 'visitor-local',
    ).length;
    assert(inStateCount === 1, 'Case 1c: Store 中只剩 1 条', `实际 ${inStateCount}`);
  }

  // ============================================================
  // ✅ Case 2: 归并后收藏页只显示一条记录（收藏数 = 1）
  // ============================================================
  if (case1State) {
    const case2Count = case1State.getFavoriteCount('art-101');
    assert(case2Count === 1, `Case 2: getFavoriteCount('art-101') = 1`, `实际 ${case2Count}`);
  }

  // ============================================================
  // ✅ Case 3: 排行榜按唯一访客作品对计数，不被重复抬高
  // ============================================================
  await clearFavorites(db);
  const case3Records: FavoriteRecord[] = [];
  // visitor-local 给 art-101 收藏 5 次（应该只计 1）
  for (let i = 0; i < 5; i++) {
    case3Records.push({ id: randomLegacyId(), artworkId: 'art-101', visitorId: 'visitor-local', createdAt: 1000 + i });
  }
  // visitor-a 给 art-101 收藏 3 次（应该只计 1）
  for (let i = 0; i < 3; i++) {
    case3Records.push({ id: randomLegacyId(), artworkId: 'art-101', visitorId: 'visitor-a', createdAt: 2000 + i });
  }
  // visitor-b 给 art-101 收藏 2 次（应该只计 1）
  for (let i = 0; i < 2; i++) {
    case3Records.push({ id: randomLegacyId(), artworkId: 'art-101', visitorId: 'visitor-b', createdAt: 3000 + i });
  }
  // art-102：visitor-local 收藏 4 次（只计 1），visitor-c 收藏 1 次（计 1）→ 共 2
  for (let i = 0; i < 4; i++) {
    case3Records.push({ id: randomLegacyId(), artworkId: 'art-102', visitorId: 'visitor-local', createdAt: 4000 + i });
  }
  case3Records.push({ id: randomLegacyId(), artworkId: 'art-102', visitorId: 'visitor-c', createdAt: 5000 });
  await insertRecords(db, case3Records);

  const case3State = await resetAndInitStore();
  if (case3State) {
    const art101Count = case3State.getFavoriteCount('art-101');
    assert(art101Count === 3, `Case 3a: art-101 被 3 个不同访客收藏 → count = 3`, `实际 ${art101Count}（不应对 10 条记录计数）`);
    const art102Count = case3State.getFavoriteCount('art-102');
    assert(art102Count === 2, `Case 3b: art-102 被 2 个不同访客收藏 → count = 2`, `实际 ${art102Count}（不应对 5 条记录计数）`);
  }
  const case3After = await readAllRecords(db);
  assert(case3After.length === 5, 'Case 3c: DB 中只剩 5 条（3+2 唯一对）', `实际 ${case3After.length}`);

  // ============================================================
  // ✅ Case 4: 混合新老格式 id 的多访客场景去重正确
  // ============================================================
  await clearFavorites(db);
  const case4Records: FavoriteRecord[] = [
    // 新格式 + 老格式重复（同一访客同一作品）→ 去重后剩 1，且 id 规范化
    { id: composeCanonicalId('visitor-x', 'art-200'), artworkId: 'art-200', visitorId: 'visitor-x', createdAt: 1000 },
    { id: randomLegacyId(), artworkId: 'art-200', visitorId: 'visitor-x', createdAt: 1100 },
    { id: randomLegacyId(), artworkId: 'art-200', visitorId: 'visitor-x', createdAt: 1200 },
    // 只有新格式 → 原样保留
    { id: composeCanonicalId('visitor-y', 'art-201'), artworkId: 'art-201', visitorId: 'visitor-y', createdAt: 2000 },
    // 只有老格式 2 条 → 归并为 1 条且 id 规范化
    { id: randomLegacyId(), artworkId: 'art-202', visitorId: 'visitor-z', createdAt: 3000 },
    { id: randomLegacyId(), artworkId: 'art-202', visitorId: 'visitor-z', createdAt: 3100 },
  ];
  await insertRecords(db, case4Records);
  const case4State = await resetAndInitStore();
  const case4After = await readAllRecords(db);
  assert(case4After.length === 3, 'Case 4a: 3 个唯一访客作品对 → DB 共 3 条', `实际 ${case4After.length}`);

  const allIdsValid = case4After.every(
    (r) => r.id === composeCanonicalId(r.visitorId, r.artworkId),
  );
  assert(allIdsValid, 'Case 4b: 所有记录 id 均已规范化为 fav-visitorId-artworkId',
    case4After.map((r) => `${r.visitorId}/${r.artworkId} → ${r.id}`).join('; '));

  // ============================================================
  // ✅ Case 5: 去重后移除收藏能正确删除所有残留
  // ============================================================
  if (case4State) {
    await case4State.removeFavorite('art-200', 'visitor-x');
    const case5After = await readAllRecords(db);
    const stillHasArt200 = case5After.some(
      (r) => r.artworkId === 'art-200' && r.visitorId === 'visitor-x',
    );
    assert(!stillHasArt200, 'Case 5a: removeFavorite 后 art-200/visitor-x 记录全部删除', `DB 中仍有 ${case5After.filter(r => r.artworkId === 'art-200' && r.visitorId === 'visitor-x').length} 条`);

    const case5State = case4State;
    const case5InState = case5State.favorites.filter(
      (f: FavoriteRecord) => f.artworkId === 'art-200' && f.visitorId === 'visitor-x',
    );
    assert(case5InState.length === 0, 'Case 5b: Store 中也已移除', `实际 ${case5InState.length}`);
  }

  // ============================================================
  // ✅ Case 6: 去重后再收藏不会产生重复
  // ============================================================
  await clearFavorites(db);
  const case6Seed: FavoriteRecord[] = [
    { id: randomLegacyId(), artworkId: 'art-300', visitorId: 'visitor-local', createdAt: 1000 },
    { id: randomLegacyId(), artworkId: 'art-300', visitorId: 'visitor-local', createdAt: 1100 },
  ];
  await insertRecords(db, case6Seed);
  const case6State = await resetAndInitStore();
  if (case6State) {
    // 先确认去重后状态
    const case6CountBefore = case6State.getFavoriteCount('art-300');
    assert(case6CountBefore === 1, 'Case 6a: 去重后初始 count = 1', `实际 ${case6CountBefore}`);
    // 再调用 addFavorite 两次
    await case6State.addFavorite('art-300', 'visitor-local');
    await case6State.addFavorite('art-300', 'visitor-local');
    const case6CountAfter = case6State.getFavoriteCount('art-300');
    assert(case6CountAfter === 1, 'Case 6b: 再 addFavorite 两次后 count 仍为 1', `实际 ${case6CountAfter}`);
    const case6DbAfter = await readAllRecords(db);
    const case6DbCount = case6DbAfter.filter(
      (r) => r.artworkId === 'art-300' && r.visitorId === 'visitor-local',
    ).length;
    assert(case6DbCount === 1, 'Case 6c: DB 中也只有 1 条', `实际 ${case6DbCount}`);
  }

  // ============================================================
  // ✅ Case 7: 迁移后 id 格式符合规范 & 最早 createdAt 被保留
  // ============================================================
  await clearFavorites(db);
  const case7Records: FavoriteRecord[] = [
    { id: randomLegacyId(), artworkId: 'art-400', visitorId: 'visitor-m', createdAt: 9999 },
    { id: randomLegacyId(), artworkId: 'art-400', visitorId: 'visitor-m', createdAt: 1000 }, // 最早
    { id: randomLegacyId(), artworkId: 'art-400', visitorId: 'visitor-m', createdAt: 5000 },
  ];
  await insertRecords(db, case7Records);
  await resetAndInitStore();
  const case7After = await readAllRecords(db);
  assert(case7After.length === 1, `Case 7a: 只保留 1 条`, `实际 ${case7After.length}`);
  if (case7After[0]) {
    const expectedId = composeCanonicalId('visitor-m', 'art-400');
    assert(case7After[0].id === expectedId, `Case 7b: id = ${expectedId}`, `实际 ${case7After[0].id}`);
    assert(case7After[0].createdAt === 1000, `Case 7c: 保留最早 createdAt (1000)`, `实际 ${case7After[0].createdAt}`);
  }

  // ---------- Cleanup ----------
  await clearFavorites(db);
  db.close();

  const summary = `\n%c测试完成：%c${passed} 项通过${failed > 0 ? `，%c${failed} 项失败` : '%c'}%c`;
  console.log(
    summary,
    'font-weight: bold; font-size: 13px',
    'color: #16a34a; font-weight: bold; font-size: 13px',
    failed > 0 ? 'color: #dc2626; font-weight: bold; font-size: 13px' : '',
    'color: inherit',
  );

  return { passed, failed, details };
}

window.runFavoriteDedupTests = runFavoriteDedupTests;

// 在 Console 直接执行：
//   await runFavoriteDedupTests()
