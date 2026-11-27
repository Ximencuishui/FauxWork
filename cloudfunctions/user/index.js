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

function todayKey() {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
}

function ok(data) {
  return { ok: true, data: data || {} };
}

function fail(message) {
  return { ok: false, message: message };
}

async function findUser(openid) {
  const res = await db.collection('users').where({ openid: openid }).limit(1).get();
  return res.data[0] || null;
}

async function ensureUser(openid) {
  let user = await findUser(openid);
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
    const added = await db.collection('users').add({ data: doc });
    doc._id = added._id;
    user = doc;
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
    openid: user.openid,
    nickName: user.nickName,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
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
      const bio = String(event.bio || '').slice(0, 100);
      await db.collection('users').where({ openid: openid }).update({
        data: { bio: bio, updatedAt: db.serverDate() },
      });
      return ok({});
    }

    if (action === 'getDetail') {
      const target = String(event.openid || '');
      const res = await db.collection('users').where({ openid: target }).limit(1).get();
      if (!res.data.length) return fail('用户不存在');
      return ok({ user: publicProfile(res.data[0]) });
    }

    if (action === 'block') {
      const target = String(event.targetOpenid || '');
      if (!target || target === openid) return fail('参数错误');
      await db.collection('blocks').doc(openid + ':' + target).set({
        data: { openid: openid, targetOpenid: target, createdAt: db.serverDate() },
      });
      return ok({});
    }

    if (action === 'report') {
      const reason = String(event.reason || '').slice(0, 200);
      if (!reason) return fail('请填写原因');
      await db.collection('reports').add({
        data: {
          reporterOpenid: openid,
          targetType: String(event.targetType || 'feed').slice(0, 20),
          targetId: String(event.targetId || '').slice(0, 100),
          reason: reason,
          status: 'pending',
          createdAt: db.serverDate(),
        },
      });
      return ok({});
    }

    return fail('未知操作');
  } catch (err) {
    return fail(err.message || '服务异常');
  }
};
