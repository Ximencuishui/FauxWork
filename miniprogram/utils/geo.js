function getLocation() {
  return new Promise(function (resolve, reject) {
    wx.getLocation({ type: 'gcj02', success: resolve, fail: reject });
  });
}

function chooseLocation() {
  return new Promise(function (resolve, reject) {
    wx.chooseLocation({ success: resolve, fail: reject });
  });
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

module.exports = {
  getLocation: getLocation,
  chooseLocation: chooseLocation,
  distanceMeters: distanceMeters,
};
