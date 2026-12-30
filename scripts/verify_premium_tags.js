#!/usr/bin/env node
'use strict';
// 经典专区 → 至臻专辑：分类标签 + 按所选标签筛选专辑列表 实测脚本
// 用法: node scripts/verify_premium_tags.js
const fs = require('fs');
const path = require('path');
const { openApi } = require('../lib/car');

(async () => {
  const out = { generatedAt: new Date().toISOString(), api: 'GetPremiumAlbumList', tags: [], filterCases: [] };
  // 1) 分类标签
  // 注意：接口偶尔只返回部分标签组（如仅 2 组），重试直到拿到完整 4 组或次数用尽
  let d0 = {};
  for (let i = 0; i < 4; i++) {
    const r0 = await openApi('GetPremiumAlbumList', { pageIndex: 0, pageSize: 20, order: 0 }, { body: true });
    d0 = r0.data || {};
    if ((d0.tags || []).length >= 4) break;
    await new Promise((res) => setTimeout(res, 600));
  }
  console.log(`[分类标签] ret=${d0.ret} tags=${(d0.tags || []).length} albums=${(d0.albums || []).length} has_more=${d0.has_more}`);
  for (const t of d0.tags || []) {
    const subs = (t.subTags || []).map((s) => ({ tagId: s.tagId, tagName: s.tagName }));
    out.tags.push({ groupId: t.tagId, groupName: t.tagName, subs });
    console.log(`  ${t.tagId}:${t.tagName} (${subs.length}) -> ${subs.slice(0, 6).map((s) => s.tagId + ':' + s.tagName).join(', ')} ...`);
  }
  // 2) 按标签筛选（单标签 / 多标签 / 排序 / 分页）
  const cases = [
    { desc: '格莱美(奖项)', tags: ['6:11'] },
    { desc: '格莱美 + 00年代', tags: ['6:11', '53:919'] },
    { desc: '10年代', tags: ['53:920'] },
    { desc: '英语', tags: ['10:5'] },
    { desc: 'Pop 流派', tags: ['1:7'] },
    { desc: 'Pop + 90年代', tags: ['1:7', '53:918'] },
  ];
  for (const c of cases) {
    const r = await openApi('GetPremiumAlbumList', { pageIndex: 0, pageSize: 5, order: 0, tags: c.tags }, { body: true });
    const d = r.data || {};
    const albums = (d.albums || []).map((a) => ({ album_id: a.album_id, album_mid: a.album_mid, album_name: a.album_name, singer_name: a.singer_name, public_time: a.public_time }));
    out.filterCases.push({ desc: c.desc, tags: c.tags, ret: d.ret, has_more: d.has_more, albums });
    console.log(`[筛选] ${JSON.stringify(c.tags)} (${c.desc}) ret=${d.ret} albums=${albums.length} has_more=${d.has_more} -> ${albums.slice(0, 3).map((a) => a.album_name + '/' + a.singer_name).join(' | ')}`);
  }
  // 3) order 排序语义
  out.orderCases = [];
  for (const order of [0, 1, 2]) {
    const r = await openApi('GetPremiumAlbumList', { pageIndex: 0, pageSize: 3, order, tags: ['6:11', '53:919'] }, { body: true });
    const d = r.data || {};
    const names = (d.albums || []).map((a) => `${a.album_name}[${a.public_time}]`);
    out.orderCases.push({ order, ret: d.ret, albums: names });
    console.log(`[排序] order=${order} ret=${d.ret} -> ${names.join(' | ')}`);
  }
  // 4) 分页
  const p1 = await openApi('GetPremiumAlbumList', { pageIndex: 1, pageSize: 3, order: 0, tags: ['6:11', '53:919'] }, { body: true });
  out.page1 = { pageIndex: 1, ret: (p1.data || {}).ret, has_more: (p1.data || {}).has_more, albums: ((p1.data || {}).albums || []).map((a) => a.album_name) };
  console.log(`[分页] pageIndex=1 ret=${out.page1.ret} has_more=${out.page1.has_more} -> ${out.page1.albums.join(' | ')}`);
  // 5) 异常：tags 元素缺冒号
  const bad = await openApi('GetPremiumAlbumList', { pageIndex: 0, pageSize: 3, order: 0, tags: ['11'] }, { body: true });
  out.badTag = { tags: ['11'], ret: (bad.data || {}).ret, msg: (bad.data || {}).msg };
  console.log(`[异常] tags=["11"] ret=${out.badTag.ret} msg=${out.badTag.msg}`);

  fs.writeFileSync(path.join(__dirname, '..', 'data', 'premium_tags_verify.json'), JSON.stringify(out, null, 1));
  console.log('\n-> data/premium_tags_verify.json');
})();
