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

async function removeExpInTransaction(tx, openid, key, amount) {
  const id = openid + ':' + key;
  const existing = await tx.collection('expLogs').doc(id).get().catch(function () { return null; });
  if (!existing || !existing.data) return false;
  await tx.collection('expLogs').doc(id).remove();
  await tx.collection('users').doc(openid).update({ data: { exp: _.inc(-amount) } });
  return true;
}

async function removeExp(openid, key, amount) {
  return withTransaction(function (tx) {
    return removeExpInTransaction(tx, openid, key, amount);
  });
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
    await db.collection('users').doc(openid).update({ data: { badges: merged } });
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

async function verifyWorkspace(tx, workspaceId, event) {
  const feed = await tx.collection('feeds').doc(String(workspaceId || '')).get().catch(function () { return null; });
  if (!feed || !feed.data || feed.data.type !== 'workspace' || feed.data.status !== 'active' || !feed.data.location) {
    throw new BizError('工位不存在或不可用');
  }
  const lat = Number(event.latitude);
  const lng = Number(event.longitude);
  if (!isFinite(lat) || !isFinite(lng)) return false;
  const point = feed.data.location.coordinates;
  if (distanceMeters(lat, lng, point[1], point[0]) > 300) throw new BizError('距离工位超过 300 米，无法打卡');
  return true;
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
      const selectedEvent = pickBySeed(EVENTS, date, 'event');
      let verified = false;
      await withTransaction(async function (tx) {
        const records = (await tx.collection('checkins').where({ openid: openid, date: date }).get()).data;
        if (records.some(function (r) { return r.type === 'in'; })) throw new BizError('今天已经打过卡了');
        const workspaceId = String(event.workspaceId || '');
        if (workspaceId) verified = await verifyWorkspace(tx, workspaceId, event);
        await tx.collection('checkins').doc(openid + ':' + date + ':in').set({
          data: {
            openid: openid,
            date: date,
            type: 'in',
            verified: verified,
            workspaceId: workspaceId,
            createdAt: db.serverDate(),
          },
        });
        const user = await tx.collection('users').doc(openid).get();
        const consecutive = user.data.lastCheckInDate && dayDistance(user.data.lastCheckInDate, date) === 1;
        await tx.collection('users').doc(openid).update({
          data: {
            streak: consecutive ? (user.data.streak || 0) + 1 : 1,
            lastCheckInDate: date,
            checkInDays: _.inc(1),
            updatedAt: db.serverDate(),
          },
        });
        await addExpInTransaction(tx, openid, date, 'checkin:' + date, 20, '上班打卡');
      });
      try {
        await syncBadges(openid, date);
      } catch (err) {
        console.error('syncBadges after clockIn failed', err);
      }
      return ok({ event: selectedEvent, verified: verified });
    }

    if (action === 'clockOut') {
      let verified = false;
      await withTransaction(async function (tx) {
        const records = (await tx.collection('checkins').where({ openid: openid, date: date }).get()).data;
        const inRecord = records.filter(function (r) { return r.type === 'in'; })[0];
        if (!inRecord) throw new BizError('请先打卡上班');
        if (records.some(function (r) { return r.type === 'out'; })) throw new BizError('今天已经打过下班卡了');
        const workspaceId = String(inRecord.workspaceId || '');
        if (workspaceId) verified = await verifyWorkspace(tx, workspaceId, event);
        await tx.collection('checkins').doc(openid + ':' + date + ':out').set({
          data: {
            openid: openid,
            date: date,
            type: 'out',
            verified: verified,
            workspaceId: workspaceId,
            createdAt: db.serverDate(),
          },
        });
        await addExpInTransaction(tx, openid, date, 'checkout:' + date, 10, '下班打卡');
      });
      return ok({ verified: verified });
    }

    if (action === 'answerEvent') {
      const selected = pickBySeed(EVENTS, date, 'event');
      if (String(event.eventId || '') !== selected.id) return fail('事件已更新，请重新打开');
      const choice = selected.choices.filter(function (c) { return c.id === event.choiceId; })[0];
      if (!choice) return fail('选项无效');
      const records = await getCheckins(openid, date);
      if (!records.some(function (r) { return r.type === 'in'; })) return fail('请先打卡上班');
      const key = 'event:' + date;
      await withTransaction(async function (tx) {
        const existing = await tx.collection('eventAnswers').doc(openid + ':' + date).get().catch(function () { return null; });
        if (existing && existing.data) throw new BizError('今天已经做出选择');
        await tx.collection('eventAnswers').doc(openid + ':' + date).set({
          data: { openid: openid, date: date, eventId: selected.id, choiceId: choice.id, createdAt: db.serverDate() },
        });
        await addExpInTransaction(tx, openid, date, key, choice.exp, '职场事件 · ' + selected.title);
      });
      return ok({ feedback: choice.feedback, exp: choice.exp });
    }

    if (action === 'toggleQuest') {
      const quest = QUESTS.filter(function (q) { return q.id === event.questId; })[0];
      if (!quest) return fail('任务不存在');
      const records = await getCheckins(openid, date);
      if (!records.some(function (r) { return r.type === 'in'; })) return fail('请先打卡上班');
      const key = 'quest:' + date + ':' + quest.id;
      const logId = openid + ':' + key;
      await withTransaction(async function (tx) {
        const existing = await tx.collection('questLogs').doc(logId).get().catch(function () { return null; });
        if (existing && existing.data) {
          await tx.collection('questLogs').doc(logId).remove();
          await removeExpInTransaction(tx, openid, key, quest.exp);
        } else {
          await tx.collection('questLogs').doc(logId).set({
            data: { openid: openid, date: date, questId: quest.id, createdAt: db.serverDate() },
          });
          await addExpInTransaction(tx, openid, date, key, quest.exp, '副本任务 · ' + quest.title);
        }
      });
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
    if (err instanceof BizError) return fail(err.message);
    console.error('checkin cloud function error', err);
    return fail('服务异常，请稍后重试');
  }
};
