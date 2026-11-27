const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const _ = db.command;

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

async function ensureUser(openid) {
  const res = await db.collection('users').where({ openid: openid }).limit(1).get();
  if (res.data.length) return res.data[0];
  const doc = {
    openid: openid,
    nickName: '上班搭子',
    bio: '',
    exp: 0,
    streak: 0,
    lastCheckInDate: '',
    checkInDays: 0,
    badges: [],
    createdAt: db.serverDate(),
    updatedAt: db.serverDate(),
  };
  const added = await db.collection('users').add({ data: doc });
  doc._id = added._id;
  return doc;
}

async function addExp(openid, date, key, amount, reason) {
  const id = openid + ':' + key;
  try {
    await db.collection('expLogs').doc(id).get();
    return false;
  } catch (e) {
    await db.collection('expLogs').doc(id).set({
      data: { openid: openid, date: date, key: key, amount: amount, reason: reason, createdAt: db.serverDate() },
    });
    await db.collection('users').where({ openid: openid }).update({ data: { exp: _.inc(amount) } });
    return true;
  }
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
      const res = await db.collection('feeds').where({ type: 'buddy', status: 'active' }).limit(30).get();
      const items = res.data.filter(function (item) { return item.openid !== openid; });
      const random = mulberry32(hashString(date + ':buddies'));
      for (let i = items.length - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        const temp = items[i];
        items[i] = items[j];
        items[j] = temp;
      }
      const ids = items.slice(0, 3).map(function (item) { return item.openid; });
      let users = [];
      if (ids.length) users = (await db.collection('users').where({ openid: _.in(ids) }).get()).data;
      const nameMap = {};
      users.forEach(function (user) { nameMap[user.openid] = user.nickName; });
      return ok({
        list: items.slice(0, 3).map(function (item) {
          return { id: item._id, openid: item.openid, title: item.title, authorName: nameMap[item.openid] || '上班搭子' };
        }),
      });
    }

    if (action === 'invite') {
      const target = String(event.targetOpenid || '');
      if (!target || target === openid) return fail('参数错误');
      const check = await db.collection('checkins').where({ openid: openid, date: date, type: 'in' }).count();
      if (!check.total) return fail('请先打卡上班');
      const count = await db.collection('invites').where({ fromOpenid: openid, date: date }).count();
      if (count.total >= 3) return fail('今天最多邀请 3 位搭子');
      try {
        await db.collection('invites').doc(openid + ':' + date + ':' + target).get();
        return fail('今天已经邀请过这位搭子');
      } catch (e) {
        await db.collection('invites').doc(openid + ':' + date + ':' + target).set({
          data: { fromOpenid: openid, toOpenid: target, date: date, status: 'sent', createdAt: db.serverDate() },
        });
        await addExp(openid, date, 'buddy:' + date + ':' + target, 30, '组队邀请');
      }
      return ok({});
    }

    if (action === 'chatList') {
      const res = await db.collection('chats').where({ members: openid }).orderBy('updatedAt', 'desc').limit(30).get();
      const peers = res.data.map(function (chat) {
        return chat.members.filter(function (m) { return m !== openid; })[0];
      }).filter(Boolean);
      let users = [];
      if (peers.length) users = (await db.collection('users').where({ openid: _.in(peers) }).get()).data;
      const nameMap = {};
      users.forEach(function (user) { nameMap[user.openid] = user.nickName; });
      const chats = res.data.map(function (chat) {
        const peerOpenid = chat.members.filter(function (m) { return m !== openid; })[0];
        return {
          _id: chat._id,
          peerOpenid: peerOpenid,
          peerName: nameMap[peerOpenid] || '上班搭子',
          lastMessage: chat.lastMessage || '',
          timeText: timeText(chat.updatedAt),
        };
      });
      return ok({ chats: chats });
    }

    if (action === 'sendMessage') {
      const peer = String(event.peer || '');
      const content = String(event.content || '').trim().slice(0, 300);
      if (!peer || peer === openid) return fail('参数错误');
      if (!content) return fail('请输入内容');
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
    return fail(err.message || '服务异常');
  }
};
