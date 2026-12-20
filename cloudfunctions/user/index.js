const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const _ = db.command;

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

async function secureText(content, scene) {
  if (!content) return true;
  try {
    const res = await cloud.openapi.security.msgSecCheck({
      content: String(content),
      scene: scene || 1,
      version: 2,
    });
    const result = res && res.result ? res.result : res;
    return !result || (result.suggest !== 'risky' && result.suggest !== 'review');
  } catch (err) {
    console.error('msgSecCheck failed', err);
    return false;
  }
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
      badges: [],
      checkInDays: 0,
      createdAt: db.serverDate(),
      updatedAt: db.serverDate(),
    };
    await db.collection('users').doc(openid).set({ data: doc });
    user = Object.assign({ _id: openid }, doc);
  }
  return user;
}

function badgeViews(user) {
  const unlocked = user.badges || [];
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

function publicProfile(user) {
  return {
    nickName: user.nickName,
    avatarUrl: user.avatarUrl || '',
    bio: user.bio || '',
    totalExp: user.exp || 0,
    level: Math.floor((user.exp || 0) / 100) + 1,
    streak: user.streak || 0,
    unlockedBadges: (user.badges || []).length,
    badges: badgeViews(user),
  };
}

exports.main = async function (event) {
  const openid = cloud.getWXContext().OPENID;
  if (!openid) return fail('无法识别用户身份');
  const action = event.action;

  try {
    if (action === 'login') {
      const user = await ensureUser(openid);
      return ok({ openid: openid, user: publicProfile(user) });
    }

    if (action === 'profile') {
      const user = await ensureUser(openid);
      return ok({ profile: publicProfile(user) });
    }

    if (action === 'updateProfile') {
      const data = { updatedAt: db.serverDate() };
      if (event.bio !== undefined) {
        const bio = String(event.bio || '').trim().slice(0, 100);
        if (!(await secureText(bio, 1))) return fail('介绍内容未通过安全校验');
        data.bio = bio;
      }
      if (event.nickName !== undefined) {
        const nickName = String(event.nickName || '').trim().slice(0, 20);
        if (!nickName) return fail('昵称不能为空');
        if (!(await secureText(nickName, 1))) return fail('昵称未通过安全校验');
        data.nickName = nickName;
      }
      if (event.avatarUrl !== undefined) {
        const avatarUrl = String(event.avatarUrl || '').slice(0, 300);
        if (avatarUrl && !/^(cloud:\/\/|https:\/\/)/.test(avatarUrl)) return fail('头像地址无效');
        data.avatarUrl = avatarUrl;
      }
      if (Object.keys(data).length === 1) return fail('没有可更新的资料');
      await db.collection('users').doc(openid).update({ data: data });
      return ok({});
    }

    if (action === 'getDetail') {
      const target = String(event.openid || '');
      if (!target) return fail('参数错误');
      const blocked = await Promise.all([
        db.collection('blocks').doc(openid + ':' + target).get().catch(function () { return null; }),
        db.collection('blocks').doc(target + ':' + openid).get().catch(function () { return null; }),
      ]);
      if (blocked.some(function (item) { return item && item.data; })) return fail('用户不可见');
      const res = await db.collection('users').doc(target).get().catch(function () { return { data: null }; });
      if (!res.data) return fail('用户不存在');
      return ok({ user: publicProfile(res.data) });
    }

    if (action === 'block') {
      const target = String(event.targetOpenid || '');
      if (!target || target === openid) return fail('参数错误');
      const exists = await db.collection('users').doc(target).get().catch(function () { return { data: null }; });
      if (!exists.data) return fail('用户不存在');
      await db.collection('blocks').doc(openid + ':' + target).set({
        data: { openid: openid, targetOpenid: target, createdAt: db.serverDate() },
      });
      return ok({});
    }

    if (action === 'unblock') {
      const target = String(event.targetOpenid || '');
      if (!target) return fail('参数错误');
      await db.collection('blocks').doc(openid + ':' + target).remove().catch(function () {});
      return ok({});
    }

    if (action === 'blockList') {
      const res = await db.collection('blocks').where({ openid: openid }).get();
      return ok({ list: res.data.map(function (item) { return item.targetOpenid; }) });
    }

    if (action === 'report') {
      const reason = String(event.reason || '').trim().slice(0, 200);
      if (!reason) return fail('请填写原因');
      if (!(await consumeRateLimit(openid + ':report:' + Math.floor(Date.now() / 600000), 5))) {
        return fail('举报过于频繁，请稍后再试');
      }
      if (!(await secureText(reason, 2))) return fail('举报内容未通过安全校验');
      const targetType = ['feed', 'user', 'message'].indexOf(event.targetType) >= 0 ? event.targetType : 'feed';
      await db.collection('reports').add({
        data: {
          reporterOpenid: openid,
          targetType: targetType,
          targetId: String(event.targetId || '').slice(0, 100),
          reason: reason,
          status: 'pending',
          createdAt: db.serverDate(),
        },
      });
      return ok({});
    }

    if (action === 'reportList') {
      const res = await db.collection('reports')
        .where({ reporterOpenid: openid })
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get();
      return ok({
        list: res.data.map(function (item) {
          return { targetType: item.targetType, status: item.status || 'pending', createdAt: item.createdAt };
        }),
      });
    }

    if (action === 'feedback') {
      const adequate = event.adequate === 'yes' ? 'yes' : event.adequate === 'no' ? 'no' : '';
      if (!adequate) return fail('参数错误');
      if (!(await consumeRateLimit(openid + ':feedback:' + Math.floor(Date.now() / 86400000), 3))) return ok({});
      await db.collection('feedbacks').add({
        data: { openid: openid, type: 'recommend-count', adequate: adequate, createdAt: db.serverDate() },
      });
      return ok({});
    }

    return fail('未知操作');
  } catch (err) {
    console.error('user cloud function error', err);
    return fail('服务异常，请稍后重试');
  }
};
