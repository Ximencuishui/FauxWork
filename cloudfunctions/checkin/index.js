const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const _ = db.command;
const EVENTS = require('./events');
const QUESTS = require('./quests');

const BADGES = [
  { id: 'badge.first-checkin', name: '首次打卡', icon: '🏅', hint: '打卡一次即可解锁' },
  { id: 'badge.full-attendance', name: '全勤打工人', icon: '📆', hint: '连续签到 7 天' },
  { id: 'badge.best-landlord', name: '最佳房东', icon: '🪑', hint: '单日邀请 3 位搭子' },
  { id: 'badge.city-explorer', name: '城市探索者', icon: '🧭', hint: '累计打卡 10 天' },
  { id: 'badge.buddy-newbie', name: '搭子新手', icon: '🤝', hint: '邀请 1 位搭子' },
];

function ok(data) {
  return { ok: true, data: data || {} };
}
function fail(message) {
  return { ok: false, message: message };
}
function todayKey() {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
}
function dayDistance(from, to) {
  const a = from.split('-');
  const b = to.split('-');
  return Math.round(
    (Date.UTC(Number(b[0]), Number(b[1]) - 1, Number(b[2])) - Date.UTC(Number(a[0]), Number(a[1]) - 1, Number(a[2]))) /
      86400000,
  );
}
function hashString(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
function pickBySeed(items, key, salt) {
  let state = hashString(key + ':' + salt);
  state = (state + 0x6d2b79f5) >>> 0;
  let value = state;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  const random = ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  return items[Math.floor(random * items.length)];
}
function distanceMeters(lat1, lng1, lat2, lng2) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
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

async function removeExp(openid, key, amount) {
  const id = openid + ':' + key;
  try {
    await db.collection('expLogs').doc(id).remove();
    await db.collection('users').where({ openid: openid }).update({ data: { exp: _.inc(-amount) } });
    return true;
  } catch (e) {
    return false;
  }
}

async function syncBadges(openid, date) {
  const user = await ensureUser(openid);
  const todayInvites = await db.collection('invites').where({ fromOpenid: openid, date: date }).count();
  const allInvites = await db.collection('invites').where({ fromOpenid: openid }).count();
  const candidates = [];
  if ((user.checkInDays || 0) >= 1) candidates.push('badge.first-checkin');
  if ((user.streak || 0) >= 7) candidates.push('badge.full-attendance');
  if (todayInvites.total >= 3) candidates.push('badge.best-landlord');
  if ((user.checkInDays || 0) >= 10) candidates.push('badge.city-explorer');
  if (allInvites.total >= 1) candidates.push('badge.buddy-newbie');
  const merged = Array.from(new Set((user.badges || []).concat(candidates)));
  if (merged.length !== (user.badges || []).length) {
    await db.collection('users').where({ openid: openid }).update({ data: { badges: merged } });
  }
  return merged;
}

function badgeViews(unlocked) {
  return BADGES.map(function (badge) {
    return {
      id: badge.id,
      name: badge.name,
      icon: badge.icon,
      hint: badge.hint,
      unlocked: unlocked.indexOf(badge.id) >= 0,
    };
  });
}

async function getCheckins(openid, date) {
  const res = await db.collection('checkins').where({ openid: openid, date: date }).get();
  return res.data;
}

async function getExpToday(openid, date) {
  const res = await db.collection('expLogs').where({ openid: openid, date: date }).get();
  return res.data.reduce(function (sum, item) {
    return sum + item.amount;
  }, 0);
}

exports.main = async function (event) {
  const openid = cloud.getWXContext().OPENID;
  if (!openid) return fail('无法识别用户身份');
  const action = event.action;
  const date = todayKey();

  try {
    await ensureUser(openid);

    if (action === 'today') {
      const records = await getCheckins(openid, date);
      const hasIn = records.some(function (r) { return r.type === 'in'; });
      const hasOut = records.some(function (r) { return r.type === 'out'; });
      const answerRes = await db.collection('eventAnswers').doc(openid + ':' + date).get().catch(function () { return { data: null }; });
      const answer = answerRes.data;
      const selectedEvent = pickBySeed(EVENTS, date, 'event');
      const eventView = Object.assign({}, selectedEvent);
      if (hasIn && answer) eventView.chosenId = answer.choiceId;

      const doneRes = await db.collection('questLogs').where({ openid: openid, date: date }).get();
      const doneIds = doneRes.data.map(function (item) { return item.questId; });
      const quests = QUESTS.map(function (quest) {
        return Object.assign({}, quest, { done: doneIds.indexOf(quest.id) >= 0 });
      });
      const user = await ensureUser(openid);
      return ok({
        today: {
          checkedIn: hasIn,
          checkedOut: hasOut,
          locationVerified: hasIn && records.some(function (r) { return r.type === 'in' && r.verified; }),
          streak: user.streak || 0,
          expToday: await getExpToday(openid, date),
          event: hasIn ? eventView : null,
          quests: quests,
          questsDone: doneIds.length,
          questsTotal: QUESTS.length,
        },
      });
    }

    if (action === 'clockIn') {
      const records = await getCheckins(openid, date);
      if (records.some(function (r) { return r.type === 'in'; })) return fail('今天已经打过卡了');
      let verified = false;
      if (event.workspaceId) {
        const feed = await db.collection('feeds').doc(String(event.workspaceId)).get().catch(function () { return { data: null }; });
        if (!feed.data || !feed.data.location) return fail('工位不存在或未提供位置');
        const lat = Number(event.latitude);
        const lng = Number(event.longitude);
        if (!isFinite(lat) || !isFinite(lng)) return fail('需要定位才能校验工位');
        const point = feed.data.location.coordinates;
        if (distanceMeters(lat, lng, point[1], point[0]) > 300) return fail('距离工位超过 300 米，无法打卡');
        verified = true;
      }
      await db.collection('checkins').doc(openid + ':' + date + ':in').set({
        data: {
          openid: openid,
          date: date,
          type: 'in',
          verified: verified,
          workspaceId: String(event.workspaceId || ''),
          createdAt: db.serverDate(),
        },
      });
      const user = await ensureUser(openid);
      const consecutive = user.lastCheckInDate && dayDistance(user.lastCheckInDate, date) === 1;
      await db.collection('users').where({ openid: openid }).update({
        data: {
          streak: consecutive ? (user.streak || 0) + 1 : 1,
          lastCheckInDate: date,
          checkInDays: _.inc(1),
        },
      });
      await addExp(openid, date, 'checkin:' + date, 20, '上班打卡');
      await syncBadges(openid, date);
      return ok({ event: pickBySeed(EVENTS, date, 'event') });
    }

    if (action === 'clockOut') {
      const records = await getCheckins(openid, date);
      if (!records.some(function (r) { return r.type === 'in'; })) return fail('请先打卡上班');
      if (records.some(function (r) { return r.type === 'out'; })) return fail('今天已经打过下班卡了');
      await db.collection('checkins').doc(openid + ':' + date + ':out').set({
        data: { openid: openid, date: date, type: 'out', createdAt: db.serverDate() },
      });
      await addExp(openid, date, 'checkout:' + date, 10, '下班打卡');
      return ok({});
    }

    if (action === 'answerEvent') {
      const selected = pickBySeed(EVENTS, date, 'event');
      if (String(event.eventId || '') !== selected.id) return fail('事件已更新，请重新打开');
      const choice = selected.choices.filter(function (c) { return c.id === event.choiceId; })[0];
      if (!choice) return fail('选项无效');
      const records = await getCheckins(openid, date);
      if (!records.some(function (r) { return r.type === 'in'; })) return fail('请先打卡上班');
      try {
        await db.collection('eventAnswers').doc(openid + ':' + date).get();
        return fail('今天已经做出选择');
      } catch (e) {
        await db.collection('eventAnswers').doc(openid + ':' + date).set({
          data: { openid: openid, date: date, eventId: selected.id, choiceId: choice.id, createdAt: db.serverDate() },
        });
        await addExp(openid, date, 'event:' + date, choice.exp, '职场事件 · ' + selected.title);
      }
      return ok({ feedback: choice.feedback, exp: choice.exp });
    }

    if (action === 'toggleQuest') {
      const quest = QUESTS.filter(function (q) { return q.id === event.questId; })[0];
      if (!quest) return fail('任务不存在');
      const records = await getCheckins(openid, date);
      if (!records.some(function (r) { return r.type === 'in'; })) return fail('请先打卡上班');
      const key = 'quest:' + date + ':' + quest.id;
      const logId = openid + ':' + key;
      let exists = true;
      try {
        await db.collection('questLogs').doc(logId).get();
      } catch (e) {
        exists = false;
      }
      if (exists) {
        await db.collection('questLogs').doc(logId).remove();
        await removeExp(openid, key, quest.exp);
      } else {
        await db.collection('questLogs').doc(logId).set({
          data: { openid: openid, date: date, questId: quest.id, createdAt: db.serverDate() },
        });
        await addExp(openid, date, key, quest.exp, '副本任务 · ' + quest.title);
      }
      return ok({});
    }

    if (action === 'stats') {
      const month = String(event.month || date.slice(0, 7)).slice(0, 7);
      const res = await db.collection('checkins').where({ openid: openid, date: _.gte(month + '-01').and(_.lte(month + '-31')) }).get();
      const map = {};
      res.data.forEach(function (r) {
        if (!map[r.date]) map[r.date] = { date: r.date, checkedIn: false, checkedOut: false };
        if (r.type === 'in') map[r.date].checkedIn = true;
        if (r.type === 'out') map[r.date].checkedOut = true;
      });
      const days = Object.keys(map)
        .sort()
        .map(function (key) {
          const item = map[key];
          item.label = Number(key.split('-')[2]);
          return item;
        });
      return ok({ days: days });
    }

    if (action === 'report') {
      const records = await getCheckins(openid, date);
      const inRecord = records.filter(function (r) { return r.type === 'in'; })[0];
      const answerRes = await db.collection('eventAnswers').doc(openid + ':' + date).get().catch(function () { return { data: null }; });
      const selected = pickBySeed(EVENTS, date, 'event');
      const choice = answerRes.data
        ? selected.choices.filter(function (c) { return c.id === answerRes.data.choiceId; })[0]
        : null;
      const doneRes = await db.collection('questLogs').where({ openid: openid, date: date }).count();
      const inviteRes = await db.collection('invites').where({ fromOpenid: openid, date: date }).count();
      const unlocked = await syncBadges(openid, date);
      const user = await ensureUser(openid);
      const expToday = await getExpToday(openid, date);
      return ok({
        report: {
          date: date,
          expToday: expToday,
          totalExp: user.exp || 0,
          level: Math.floor((user.exp || 0) / 100) + 1,
          nextLevelExp: 100 - ((user.exp || 0) % 100),
          questsDone: doneRes.total,
          questsTotal: QUESTS.length,
          streak: user.streak || 0,
          invites: inviteRes.total,
          checkInTime: inRecord ? new Date(inRecord.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : null,
          eventFeedback: choice ? choice.feedback : null,
          unlockedBadges: unlocked.length,
          badges: badgeViews(unlocked),
        },
      });
    }

    return fail('未知操作');
  } catch (err) {
    return fail(err.message || '服务异常');
  }
};
