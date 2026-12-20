const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const COLLECTIONS = [
  'users',
  'feeds',
  'checkins',
  'expLogs',
  'questLogs',
  'eventAnswers',
  'invites',
  'chats',
  'messages',
  'reports',
  'blocks',
  'feedbacks',
  'rateLimits',
];

let store;
let db;
let currentOpenid;
let secCheckResult;
let txWrites;
let txSequence;
let geoNearFails;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function makeOp(op, val) {
  return {
    _op: op,
    _val: val,
    and: function (other) {
      return makeOp('andOp', [this, other]);
    },
  };
}

function matchValue(value, expected) {
  if (!expected || !expected._op) return value === expected;
  if (expected._op === 'andOp') return expected._val.every(function (item) { return matchValue(value, item); });
  if (expected._op === 'in') return expected._val.indexOf(value) >= 0;
  if (expected._op === 'nin') return expected._val.indexOf(value) < 0;
  if (expected._op === 'gte') return value >= expected._val;
  if (expected._op === 'lte') return value <= expected._val;
  if (expected._op === 'inc') return value;
  return value === expected;
}

function matches(item, cond) {
  if (!cond) return true;
  if (cond._op === 'and') return cond._val.every(function (part) { return matches(item, part); });
  if (cond._op === 'or') return cond._val.some(function (part) { return matches(item, part); });
  return Object.keys(cond).every(function (key) {
    const expected = cond[key];
    const value = item[key];
    if (key === 'members') {
      return Array.isArray(value) && value.indexOf(expected) >= 0;
    }
    if (expected && expected._op === 'geoNear') return true;
    return matchValue(value, expected);
  });
}

function applyUpdate(item, data) {
  const next = clone(item);
  Object.keys(data).forEach(function (key) {
    const value = data[key];
    if (value && value._op === 'inc') next[key] = (item[key] || 0) + value._val;
    else next[key] = value instanceof Date ? value : clone(value);
  });
  return next;
}

function releaseTxWrites(txId) {
  Array.from(txWrites.entries()).forEach(function (entry) {
    if (entry[1] === txId) txWrites.delete(entry[0]);
  });
}

function createDb(txId) {
  const writtenKeys = [];
  function markWrite(key) {
    if (!txId) return;
    const owner = txWrites.get(key);
    if (owner && owner !== txId) throw new Error('transaction write conflict: ' + key);
    txWrites.set(key, txId);
    if (writtenKeys.indexOf(key) < 0) writtenKeys.push(key);
  }

  function docOps(name, id) {
    return {
      get: async function () {
        const item = store[name].get(id);
        if (!item) throw new Error('document not found: ' + id);
        return { data: clone(item) };
      },
      set: async function (payload) {
        markWrite(name + ':' + id);
        store[name].set(id, Object.assign({ _id: id }, clone(payload.data)));
        return { stats: { updated: 1 } };
      },
      update: async function (payload) {
        const item = store[name].get(id);
        if (!item) throw new Error('document not found: ' + id);
        markWrite(name + ':' + id);
        store[name].set(id, applyUpdate(item, payload.data));
        return { stats: { updated: 1 } };
      },
      remove: async function () {
        if (!store[name].has(id)) throw new Error('document not found: ' + id);
        markWrite(name + ':' + id);
        store[name].delete(id);
        return { stats: { removed: 1 } };
      },
    };
  }

  function collection(name) {
    let cond = null;
    let orderField = null;
    let orderDir = 'asc';
    let limitCount = 100;
    let skipCount = 0;

    const query = {
      where: function (value) {
        cond = value;
        return query;
      },
      orderBy: function (field, dir) {
        orderField = field;
        orderDir = dir;
        return query;
      },
      limit: function (count) {
        limitCount = count;
        return query;
      },
      skip: function (count) {
        skipCount = count;
        return query;
      },
      get: async function () {
        let items = Array.from(store[name].values()).filter(function (item) { return matches(item, cond); });
        if (orderField) {
          items.sort(function (a, b) {
            const left = a[orderField];
            const right = b[orderField];
            if (left === right) return 0;
            const result = left > right ? 1 : -1;
            return orderDir === 'desc' ? -result : result;
          });
        }
        return { data: items.slice(skipCount, skipCount + limitCount).map(clone) };
      },
      count: async function () {
        const total = Array.from(store[name].values()).filter(function (item) { return matches(item, cond); }).length;
        return { total: total };
      },
      doc: function (id) {
        return docOps(name, id);
      },
      add: async function (payload) {
        const data = clone(payload.data || {});
        const id = data._id || 'auto-' + (store[name].size + 1) + '-' + Math.random().toString(36).slice(2, 8);
        if (store[name].has(id)) throw new Error('duplicate key: ' + id);
        markWrite(name + ':' + id);
        store[name].set(id, Object.assign({ _id: id }, data));
        return { _id: id };
      },
    };
    return query;
  }

  return {
    collection: collection,
    writtenKeys: writtenKeys,
    command: {
      inc: function (value) { return makeOp('inc', value); },
      in: function (value) { return makeOp('in', value); },
      nin: function (value) { return makeOp('nin', value); },
      or: function (value) { return makeOp('or', value); },
      and: function (value) { return makeOp('and', value); },
      gte: function (value) { return makeOp('gte', value); },
      lte: function (value) { return makeOp('lte', value); },
      geoNear: function (value) {
        if (geoNearFails) throw new Error('geoNear unavailable');
        return makeOp('geoNear', value);
      },
    },
    Geo: {
      Point: function (lng, lat) { return { coordinates: [lng, lat] }; },
    },
    serverDate: function () { return new Date(); },
    startTransaction: async function () {
      const txId = ++txSequence;
      const txDb = createDb(txId);
      const snapshot = {};
      COLLECTIONS.forEach(function (name) { snapshot[name] = new Map(clone(Array.from(store[name].entries()))); });
      return {
        collection: txDb.collection,
        commit: async function () {
          releaseTxWrites(txId);
        },
        rollback: async function () {
          txDb.writtenKeys.forEach(function (key) {
            const separator = key.indexOf(':');
            const name = key.slice(0, separator);
            const id = key.slice(separator + 1);
            if (snapshot[name].has(id)) store[name].set(id, clone(snapshot[name].get(id)));
            else store[name].delete(id);
          });
          releaseTxWrites(txId);
        },
      };
    },
  };
}

const fakeSdk = {
  DYNAMIC_CURRENT_ENV: 'test',
  init: function () {},
  database: function () { return db; },
  getWXContext: function () { return { OPENID: currentOpenid }; },
  openapi: {
    security: {
      msgSecCheck: async function () { return { result: clone(secCheckResult) }; },
    },
  },
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'wx-server-sdk') return fakeSdk;
  return originalLoad.apply(this, arguments);
};

function reset() {
  store = {};
  COLLECTIONS.forEach(function (name) { store[name] = new Map(); });
  txWrites = new Map();
  txSequence = 0;
  db = createDb();
  currentOpenid = 'u1';
  secCheckResult = { suggest: 'pass' };
  geoNearFails = false;
}

function load(name) {
  const path = require.resolve('../cloudfunctions/' + name + '/index.js');
  delete require.cache[path];
  return require(path).main;
}

async function call(name, action, data, openid) {
  currentOpenid = openid;
  return load(name)(Object.assign({ action: action }, data || {}));
}

async function login(openid) {
  const res = await call('user', 'login', {}, openid);
  assert.equal(res.ok, true, res.message);
}

test('拉黑后双方无法互相发消息', async function () {
  reset();
  await login('u1');
  await login('u2');
  assert.equal((await call('user', 'block', { targetOpenid: 'u2' }, 'u1')).ok, true);

  const blocked = await call('social', 'sendMessage', { peer: 'u1', content: '你好' }, 'u2');
  assert.equal(blocked.ok, false);
  assert.match(blocked.message, /拉黑/);

  const reverse = await call('social', 'sendMessage', { peer: 'u2', content: '你好' }, 'u1');
  assert.equal(reverse.ok, false);
  assert.match(reverse.message, /拉黑/);
});

test('每日推荐与附近列表过滤被拉黑用户', async function () {
  reset();
  await login('u1');
  await login('u2');
  await db.collection('feeds').add({ data: { openid: 'u2', type: 'buddy', status: 'active', title: 'U2 发布' } });
  assert.equal((await call('user', 'block', { targetOpenid: 'u2' }, 'u1')).ok, true);

  const recommend = await call('social', 'recommend', {}, 'u1');
  assert.equal(recommend.ok, true);
  assert.equal(recommend.data.list.some(function (item) { return item.openid === 'u2'; }), false);

  const list = await call('feed', 'list', { type: 'buddy' }, 'u1');
  assert.equal(list.ok, true);
  assert.equal(list.data.list.some(function (item) { return item.authorOpenid === 'u2'; }), false);
});

test('下班打卡复用上班工位位置校验', async function () {
  reset();
  await login('u1');
  const added = await db.collection('feeds').add({
    data: { openid: 'u2', type: 'workspace', status: 'active', location: new db.Geo.Point(121.4737, 31.2304) },
  });
  const clockIn = await call('checkin', 'clockIn', {
    workspaceId: added._id,
    latitude: 31.2304,
    longitude: 121.4737,
  }, 'u1');
  assert.equal(clockIn.ok, true, clockIn.message);
  assert.equal(clockIn.data.verified, true);

  const far = await call('checkin', 'clockOut', { latitude: 31.3304, longitude: 121.5737 }, 'u1');
  assert.equal(far.ok, false);
  assert.match(far.message, /300 米/);

  const near = await call('checkin', 'clockOut', { latitude: 31.2305, longitude: 121.4738 }, 'u1');
  assert.equal(near.ok, true, near.message);
  assert.equal(near.data.verified, true);
});

test('重复打卡不会重复发放经验', async function () {
  reset();
  await login('u1');
  assert.equal((await call('checkin', 'clockIn', {}, 'u1')).ok, true);
  const again = await call('checkin', 'clockIn', {}, 'u1');
  assert.equal(again.ok, false);
  const logs = await db.collection('expLogs').where({ openid: 'u1' }).get();
  assert.equal(logs.data.length, 1);
  const user = await db.collection('users').doc('u1').get();
  assert.equal(user.data.exp, 20);
});

test('每日邀请上限在事务中生效', async function () {
  reset();
  for (const openid of ['u1', 'u2', 'u3', 'u4', 'u5']) await login(openid);
  await call('checkin', 'clockIn', {}, 'u1');
  for (const target of ['u2', 'u3', 'u4']) {
    const res = await call('social', 'invite', { targetOpenid: target }, 'u1');
    assert.equal(res.ok, true, res.message);
  }
  const fourth = await call('social', 'invite', { targetOpenid: 'u5' }, 'u1');
  assert.equal(fourth.ok, false);
  assert.match(fourth.message, /最多邀请 3 位/);
});

test('违规内容被内容安全接口拦截', async function () {
  reset();
  await login('u1');
  secCheckResult = { suggest: 'risky' };
  const res = await call('feed', 'publish', {
    type: 'buddy',
    title: '违规内容',
    description: '违规内容',
    latitude: 31.2304,
    longitude: 121.4737,
  }, 'u1');
  assert.equal(res.ok, false);
  assert.match(res.message, /安全校验/);
  const feeds = await db.collection('feeds').get();
  assert.equal(feeds.data.length, 0);
});

test('撤销副本任务会回滚经验流水', async function () {
  reset();
  await login('u1');
  await call('checkin', 'clockIn', {}, 'u1');
  const questId = require('../cloudfunctions/checkin/quests.js')[0].id;
  assert.equal((await call('checkin', 'toggleQuest', { questId: questId }, 'u1')).ok, true);
  assert.equal((await call('checkin', 'toggleQuest', { questId: questId }, 'u1')).ok, true);
  const logs = await db.collection('expLogs').where({ openid: 'u1' }).get();
  assert.equal(logs.data.length, 1);
  const user = await db.collection('users').doc('u1').get();
  assert.equal(user.data.exp, 20);
});

test('被对方拉黑时用户详情不可见', async function () {
  reset();
  await login('u1');
  await login('u2');
  assert.equal((await call('user', 'block', { targetOpenid: 'u1' }, 'u2')).ok, true);
  const detail = await call('user', 'getDetail', { openid: 'u2' }, 'u1');
  assert.equal(detail.ok, false);
  assert.match(detail.message, /不可见/);
});

test('非工位类型不能用于工位打卡', async function () {
  reset();
  await login('u1');
  const added = await db.collection('feeds').add({
    data: { openid: 'u2', type: 'buddy', status: 'active', location: new db.Geo.Point(121.4737, 31.2304) },
  });
  const res = await call('checkin', 'clockIn', {
    workspaceId: added._id,
    latitude: 31.2304,
    longitude: 121.4737,
  }, 'u1');
  assert.equal(res.ok, false);
  assert.match(res.message, /工位/);
});

test('拒绝定位时工位打卡标记未校验且可下班', async function () {
  reset();
  await login('u1');
  const added = await db.collection('feeds').add({
    data: { openid: 'u2', type: 'workspace', status: 'active', location: new db.Geo.Point(121.4737, 31.2304) },
  });
  const clockIn = await call('checkin', 'clockIn', { workspaceId: added._id }, 'u1');
  assert.equal(clockIn.ok, true, clockIn.message);
  assert.equal(clockIn.data.verified, false);
  const clockOut = await call('checkin', 'clockOut', {}, 'u1');
  assert.equal(clockOut.ok, true, clockOut.message);
  assert.equal(clockOut.data.verified, false);
});

test('并发邀请最多成功 3 次', async function () {
  reset();
  for (const openid of ['u1', 'u2', 'u3', 'u4', 'u5']) await login(openid);
  await call('checkin', 'clockIn', {}, 'u1');
  const results = await Promise.all(
    ['u2', 'u3', 'u4', 'u5'].map(function (target) {
      return call('social', 'invite', { targetOpenid: target }, 'u1');
    }),
  );
  assert.equal(results.filter(function (item) { return item.ok; }).length, 3);
  const invites = await db.collection('invites').where({ fromOpenid: 'u1' }).get();
  assert.equal(invites.data.length, 3);
});

test('发布与举报有频率限制', async function () {
  reset();
  await login('u1');
  const payload = { type: 'buddy', title: 'T', description: 'D', latitude: 31.2304, longitude: 121.4737 };
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await call('feed', 'publish', payload, 'u1')).ok, true);
  }
  const sixth = await call('feed', 'publish', payload, 'u1');
  assert.equal(sixth.ok, false);
  assert.match(sixth.message, /频繁/);

  for (let i = 0; i < 5; i += 1) {
    assert.equal((await call('user', 'report', { targetType: 'feed', targetId: 'x', reason: 'r' }, 'u1')).ok, true);
  }
  const sixthReport = await call('user', 'report', { targetType: 'feed', targetId: 'x', reason: 'r' }, 'u1');
  assert.equal(sixthReport.ok, false);
  assert.match(sixthReport.message, /频繁/);
});

test('geoNear 失败后附近列表仍可分页超过 100 条', async function () {
  reset();
  await login('u1');
  geoNearFails = true;
  for (let i = 0; i < 150; i += 1) {
    await db.collection('feeds').add({
      data: {
        openid: 'u2',
        type: 'buddy',
        status: 'active',
        title: 'F' + i,
        location: new db.Geo.Point(121.4737, 31.2304),
        createdAt: new Date(Date.now() - i * 1000),
      },
    });
  }
  const res = await call('feed', 'list', {
    type: 'buddy',
    latitude: 31.2304,
    longitude: 121.4737,
    skip: 140,
  }, 'u1');
  assert.equal(res.ok, true, res.message);
  assert.equal(res.data.list.length, 10);
  assert.equal(res.data.hasMore, false);
});
