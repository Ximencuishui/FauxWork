const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const _ = db.command;

class BizError extends Error {}

function ok(data) {
  return { ok: true, data: data || {} };
}

function fail(message) {
  return { ok: false, message: message };
}

function todayKey() {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
}

function hashString(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return function () {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

async function withTransaction(work) {
  for (let attempt = 0; attempt <= 3; attempt += 1) {
    const transaction = await db.startTransaction();
    try {
      const result = await work(transaction);
      await transaction.commit();
      return result;
    } catch (err) {
      await transaction.rollback().catch(function () {});
      if (/conflict/i.test(err && err.message) && attempt < 3) {
        await new Promise(function (resolve) { setTimeout(resolve, 5 * (attempt + 1)); });
        continue;
      }
      throw err;
    }
  }
}

async function secureText(content, scene) {
  if (!content) return true;
  try {
    const res = await cloud.openapi.security.msgSecCheck({
      content: String(content),
      scene: scene || 4,
      version: 2,
    });
    const result = res && res.result ? res.result : res;
    return !result || (result.suggest !== 'risky' && result.suggest !== 'review');
  } catch (err) {
    console.error('msgSecCheck failed', err);
    return false;
  }
}

async function ensureUser(openid) {
  let user = null;
  try {
    const res = await db.collection('users').doc(openid).get();
    user = res.data;
  } catch (e) {
    user = null;
  }

  if (!user) {
    const legacy = await db.collection('users').where({ openid: openid }).limit(1).get();
    if (legacy.data.length) {
      user = legacy.data[0];
      const migrated = Object.assign({}, user);
      delete migrated._id;
      await db.collection('users').doc(openid).set({ data: migrated });
      await db.collection('users').doc(user._id).remove().catch(function () {});
    }
  }

  if (!user) {
    const doc = {
      openid: openid,
      nickName: '上班搭子',
      avatarUrl: '',
      bio: '',
      exp: 0,
      streak: 0,
      lastCheckInDate: '',
      checkInDays: 0,
      badges: [],
      createdAt: db.serverDate(),
      updatedAt: db.serverDate(),
    };
    await db.collection('users').doc(openid).set({ data: doc });
    user = Object.assign({ _id: openid }, doc);
  }
  return user;
}

async function addExpInTransaction(tx, openid, date, key, amount, reason) {
  const id = openid + ':' + key;
  const existing = await tx.collection('expLogs').doc(id).get().catch(function () { return null; });
  if (existing && existing.data) return false;
  await tx.collection('expLogs').doc(id).set({
    data: { openid: openid, date: date, key: key, amount: amount, reason: reason, createdAt: db.serverDate() },
  });
  await tx.collection('users').doc(openid).update({ data: { exp: _.inc(amount) } });
  return true;
}

async function blockedOpenids(openid) {
  const res = await db.collection('blocks').where(_.or([{ openid: openid }, { targetOpenid: openid }])).get();
  return res.data.map(function (item) {
    return item.openid === openid ? item.targetOpenid : item.openid;
  });
}

async function consumeRateLimit(id, limit) {
  try {
    await db.collection('rateLimits').add({
      data: { _id: id, count: 1, createdAt: db.serverDate() },
    });
    return true;
  } catch (err) {
    const updated = await db.collection('rateLimits').doc(id)
      .update({ data: { count: _.inc(1), updatedAt: db.serverDate() } })
      .catch(function () { return null; });
    if (!updated) {
      await db.collection('rateLimits').doc(id).set({ data: { count: 1, createdAt: db.serverDate() } }).catch(function () {});
      return true;
    }
    const res = await db.collection('rateLimits').doc(id).get();
    return (res.data.count || 0) <= limit;
  }
}

async function consumeRateLimitInTransaction(tx, id, limit, message) {
  const existing = await tx.collection('rateLimits').doc(id).get().catch(function () { return null; });
  const count = existing && existing.data ? (existing.data.count || 0) + 1 : 1;
  if (count > limit) throw new BizError(message);
  if (existing && existing.data) {
    await tx.collection('rateLimits').doc(id).update({ data: { count: count, updatedAt: db.serverDate() } });
  } else {
    await tx.collection('rateLimits').doc(id).set({ data: { count: count, createdAt: db.serverDate() } });
  }
  return count;
}

function timeText(date) {
  if (!date) return '';
  return new Date(date).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
}

exports.main = async function (event) {
  const openid = cloud.getWXContext().OPENID;
  if (!openid) return fail('无法识别用户身份');
  const action = event.action;
  const date = todayKey();

  try {
    await ensureUser(openid);

    if (action === 'recommend') {
      const blocked = await blockedOpenids(openid);
      const res = await db.collection('feeds').where({ type: 'buddy', status: 'active' }).limit(30).get();
      const items = res.data.filter(function (item) {
        return item.openid !== openid && blocked.indexOf(item.openid) < 0;
      });
      const random = mulberry32(hashString(date + ':buddies'));
      for (let i = items.length - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        const temp = items[i];
        items[i] = items[j];
        items[j] = temp;
      }
      const picked = items.slice(0, 3);
      const ids = picked.map(function (item) { return item.openid; });
      let users = [];
      if (ids.length) users = (await db.collection('users').where({ openid: _.in(ids) }).get()).data;
      const nameMap = {};
      users.forEach(function (user) { nameMap[user.openid] = user.nickName; });
      return ok({
        list: picked.map(function (item) {
          return { id: item._id, openid: item.openid, title: item.title, authorName: nameMap[item.openid] || '上班搭子' };
        }),
      });
    }

    if (action === 'invite') {
      const target = String(event.targetOpenid || '');
      if (!target || target === openid) return fail('参数错误');
      const blocked = await blockedOpenids(openid);
      if (blocked.indexOf(target) >= 0) return fail('对方或你已拉黑，无法邀请');
      const exists = await db.collection('users').doc(target).get().catch(function () { return { data: null }; });
      if (!exists.data) return fail('用户不存在');
      await withTransaction(async function (tx) {
        const check = await tx.collection('checkins').where({ openid: openid, date: date, type: 'in' }).count();
        if (!check.total) throw new BizError('请先打卡上班');
        await consumeRateLimitInTransaction(tx, openid + ':invite:' + date, 3, '今天最多邀请 3 位搭子');
        const id = openid + ':' + date + ':' + target;
        const duplicate = await tx.collection('invites').doc(id).get().catch(function () { return null; });
        if (duplicate && duplicate.data) throw new BizError('今天已经邀请过这位搭子');
        await tx.collection('invites').doc(id).set({
          data: { fromOpenid: openid, toOpenid: target, date: date, status: 'sent', createdAt: db.serverDate() },
        });
        await addExpInTransaction(tx, openid, date, 'buddy:' + date + ':' + target, 30, '组队邀请');
      });
      return ok({});
    }

    if (action === 'chatList') {
      const blocked = await blockedOpenids(openid);
      const res = await db.collection('chats').where({ members: openid }).orderBy('updatedAt', 'desc').limit(30).get();
      const chats = res.data.filter(function (chat) {
        const peerOpenid = chat.members.filter(function (m) { return m !== openid; })[0];
        return peerOpenid && blocked.indexOf(peerOpenid) < 0;
      });
      const peers = chats.map(function (chat) {
        return chat.members.filter(function (m) { return m !== openid; })[0];
      });
      let users = [];
      if (peers.length) users = (await db.collection('users').where({ openid: _.in(peers) }).get()).data;
      const nameMap = {};
      users.forEach(function (user) { nameMap[user.openid] = user.nickName; });
      return ok({
        chats: chats.map(function (chat) {
          const peerOpenid = chat.members.filter(function (m) { return m !== openid; })[0];
          return {
            _id: chat._id,
            peerOpenid: peerOpenid,
            peerName: nameMap[peerOpenid] || '上班搭子',
            lastMessage: chat.lastMessage || '',
            timeText: timeText(chat.updatedAt),
          };
        }),
      });
    }

    if (action === 'sendMessage') {
      const peer = String(event.peer || '');
      const content = String(event.content || '').trim().slice(0, 300);
      if (!peer || peer === openid) return fail('参数错误');
      if (!content) return fail('请输入内容');
      const blocked = await blockedOpenids(openid);
      if (blocked.indexOf(peer) >= 0) return fail('对方或你已拉黑，无法发送消息');
      const exists = await db.collection('users').doc(peer).get().catch(function () { return { data: null }; });
      if (!exists.data) return fail('用户不存在');
      if (!(await secureText(content, 4))) return fail('内容未通过安全校验');
      if (!(await consumeRateLimit(openid + ':message:' + Math.floor(Date.now() / 60000), 10))) {
        return fail('发送过于频繁，请稍后再试');
      }
      const chatId = [openid, peer].sort().join('_');
      try {
        await db.collection('chats').doc(chatId).get();
      } catch (e) {
        await db.collection('chats').doc(chatId).set({
          data: { members: [openid, peer], lastMessage: content, updatedAt: db.serverDate() },
        });
      }
      await db.collection('chats').doc(chatId).update({
        data: { lastMessage: content, updatedAt: db.serverDate() },
      });
      await db.collection('messages').add({
        data: { chatId: chatId, fromOpenid: openid, content: content, type: 'text', createdAt: db.serverDate() },
      });
      return ok({ chatId: chatId });
    }

    if (action === 'messages') {
      let chatId = String(event.chatId || '');
      if (!chatId && event.peer) chatId = [openid, String(event.peer)].sort().join('_');
      if (!chatId) return fail('参数错误');
      const chat = await db.collection('chats').doc(chatId).get().catch(function () { return { data: null }; });
      if (!chat.data || chat.data.members.indexOf(openid) < 0) return fail('无权查看该会话');
      const peerOpenid = chat.data.members.filter(function (m) { return m !== openid; })[0];
      const blocked = await blockedOpenids(openid);
      if (blocked.indexOf(peerOpenid) >= 0) return fail('会话已被拉黑');
      const res = await db.collection('messages').where({ chatId: chatId }).orderBy('createdAt', 'asc').limit(100).get();
      const messages = res.data.map(function (item) {
        return {
          _id: item._id,
          content: item.content,
          mine: item.fromOpenid === openid,
          createdAt: item.createdAt,
        };
      });
      return ok({ chatId: chatId, messages: messages });
    }

    return fail('未知操作');
  } catch (err) {
    if (err instanceof BizError) return fail(err.message);
    console.error('social cloud function error', err);
    return fail('服务异常，请稍后重试');
  }
};
