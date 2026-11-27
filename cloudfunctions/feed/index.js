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
      await db.collection('feeds').add({
        data: {
          openid: openid,
          type: type,
          title: title,
          description: description,
          tags: Array.isArray(event.tags) ? event.tags.slice(0, 5) : [],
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

    if (action === 'list') {
      const type = event.type === 'workspace' ? 'workspace' : 'buddy';
      const lat = Number(event.latitude);
      const lng = Number(event.longitude);
      let where = { type: type, status: 'active' };
      if (isFinite(lat) && isFinite(lng)) {
        where = _.and([
          { type: type, status: 'active' },
          { location: _.geoNear({ geometry: new db.Geo.Point(lng, lat), maxDistance: 5000, minDistance: 0 }) },
        ]);
      }
      const res = await db.collection('feeds').where(where).orderBy('createdAt', 'desc').limit(20).get();
      return ok({ list: await decorate(res.data, isFinite(lat) ? lat : null, isFinite(lng) ? lng : null) });
    }

    if (action === 'detail') {
      const res = await db.collection('feeds').doc(String(event.id || '')).get();
      const item = res.data;
      if (!item || item.status !== 'active') return fail('内容不存在或已下架');
      const list = await decorate([item], null, null);
      return ok({ detail: list[0] });
    }

    if (action === 'mine') {
      const res = await db.collection('feeds').where({ openid: openid }).orderBy('createdAt', 'desc').limit(20).get();
      return ok({ list: await decorate(res.data, null, null) });
    }

    return fail('未知操作');
  } catch (err) {
    return fail(err.message || '服务异常');
  }
};
