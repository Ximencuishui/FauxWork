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

function distanceMeters(lat1, lng1, lat2, lng2) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function distanceText(distance) {
  if (distance === null || distance === undefined) return '附近';
  return distance < 1000 ? distance + 'm' : (distance / 1000).toFixed(1) + 'km';
}

async function secureText(content, scene) {
  if (!content) return true;
  try {
    const res = await cloud.openapi.security.msgSecCheck({
      content: String(content),
      scene: scene || 3,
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

async function blockedOpenids(openid) {
  const res = await db.collection('blocks').where(_.or([{ openid: openid }, { targetOpenid: openid }])).get();
  return res.data.map(function (item) {
    return item.openid === openid ? item.targetOpenid : item.openid;
  });
}

async function authorMap(openids) {
  if (!openids.length) return {};
  const res = await db.collection('users').where({ openid: _.in(openids) }).get();
  const map = {};
  res.data.forEach(function (user) {
    map[user.openid] = user.nickName || '上班搭子';
  });
  return map;
}

async function decorate(feeds, latitude, longitude) {
  const names = await authorMap(feeds.map(function (item) { return item.openid; }));
  return feeds.map(function (item) {
    let distance = null;
    if (latitude !== null && item.location && item.location.coordinates) {
      distance = distanceMeters(latitude, longitude, item.location.coordinates[1], item.location.coordinates[0]);
    }
    return {
      _id: item._id,
      type: item.type,
      title: item.title,
      description: item.description,
      tags: item.tags || [],
      capacity: item.capacity || 1,
      locationName: item.locationName || '',
      authorOpenid: item.openid,
      authorName: names[item.openid] || '上班搭子',
      distanceText: distanceText(distance),
      createdAt: item.createdAt,
    };
  });
}

async function queryFeeds(where, lat, lng, skip, limit) {
  const hasLocation = isFinite(lat) && isFinite(lng);
  if (hasLocation) {
    try {
      const geoWhere = _.and([
        where,
        { location: _.geoNear({ geometry: new db.Geo.Point(lng, lat), maxDistance: 5000, minDistance: 0 }) },
      ]);
      const res = await db.collection('feeds')
        .where(geoWhere)
        .orderBy('createdAt', 'desc')
        .skip(skip)
        .limit(limit + 1)
        .get();
      return res.data;
    } catch (err) {
      console.warn('geoNear query failed, fallback to server-side distance filter', err);
    }
  }
  const need = skip + limit + 1;
  const items = [];
  const pageSize = 1000;
  const maxScanned = 10000;
  let offset = 0;
  while (items.length < need && offset < maxScanned) {
    const res = await db.collection('feeds')
      .where(where)
      .orderBy('createdAt', 'desc')
      .skip(offset)
      .limit(pageSize)
      .get();
    if (!res.data.length) break;
    const filtered = hasLocation
      ? res.data.filter(function (item) {
          if (!item.location || !item.location.coordinates) return false;
          return distanceMeters(lat, lng, item.location.coordinates[1], item.location.coordinates[0]) <= 5000;
        })
      : res.data;
    items.push.apply(items, filtered);
    offset += res.data.length;
    if (res.data.length < pageSize) break;
  }
  return items.slice(skip, need);
}

exports.main = async function (event) {
  const openid = cloud.getWXContext().OPENID;
  if (!openid) return fail('无法识别用户身份');
  const action = event.action;

  try {
    if (action === 'publish') {
      const type = event.type === 'workspace' ? 'workspace' : 'buddy';
      const title = String(event.title || '').trim().slice(0, 40);
      const description = String(event.description || '').trim().slice(0, 300);
      const lat = Number(event.latitude);
      const lng = Number(event.longitude);
      if (!title || !description) return fail('请填写标题和描述');
      if (!isFinite(lat) || !isFinite(lng)) return fail('请选择位置');
      if (!(await consumeRateLimit(openid + ':publish:' + Math.floor(Date.now() / 600000), 5))) {
        return fail('发布过于频繁，请稍后再试');
      }
      if (!(await secureText(title + ' ' + description, 3))) return fail('内容未通过安全校验');
      const tags = (Array.isArray(event.tags) ? event.tags : [])
        .filter(function (tag) { return typeof tag === 'string' && tag.trim(); })
        .slice(0, 5)
        .map(function (tag) { return tag.trim().slice(0, 12); });
      await db.collection('feeds').add({
        data: {
          openid: openid,
          type: type,
          title: title,
          description: description,
          tags: tags,
          location: new db.Geo.Point(lng, lat),
          locationName: String(event.locationName || '').slice(0, 60),
          capacity: Math.min(Math.max(Number(event.capacity) || 1, 1), 10),
          status: 'active',
          createdAt: db.serverDate(),
          updatedAt: db.serverDate(),
        },
      });
      return ok({});
    }

    if (action === 'list' || action === 'byUser') {
      const type = action === 'byUser' ? null : (event.type === 'workspace' ? 'workspace' : 'buddy');
      const lat = Number(event.latitude);
      const lng = Number(event.longitude);
      const skip = Math.max(Number(event.skip) || 0, 0);
      const pageSize = 20;
      const blocked = await blockedOpenids(openid);
      const conditions = [];
      if (type) conditions.push({ type: type });
      conditions.push({ status: 'active' });
      if (action === 'byUser') {
        const target = String(event.openid || '');
        if (!target) return fail('参数错误');
        if (blocked.indexOf(target) >= 0) return fail('用户不可见');
        conditions.push({ openid: target });
      } else if (blocked.length) {
        conditions.push({ openid: _.nin(blocked) });
      }
      const where = conditions.length === 1 ? conditions[0] : _.and(conditions);
      const items = await queryFeeds(where, lat, lng, skip, pageSize);
      const hasMore = items.length > pageSize;
      return ok({
        list: await decorate(items.slice(0, pageSize), isFinite(lat) ? lat : null, isFinite(lng) ? lng : null),
        hasMore: hasMore,
      });
    }

    if (action === 'detail') {
      const res = await db.collection('feeds').doc(String(event.id || '')).get().catch(function () { return { data: null }; });
      const item = res.data;
      if (!item || item.status !== 'active') return fail('内容不存在或已下架');
      const blocked = await blockedOpenids(openid);
      if (blocked.indexOf(item.openid) >= 0) return fail('内容不可见');
      const list = await decorate([item], null, null);
      return ok({ detail: list[0] });
    }

    if (action === 'mine') {
      const res = await db.collection('feeds').where({ openid: openid }).orderBy('createdAt', 'desc').limit(20).get();
      return ok({ list: await decorate(res.data, null, null) });
    }

    return fail('未知操作');
  } catch (err) {
    console.error('feed cloud function error', err);
    return fail('服务异常，请稍后重试');
  }
};
