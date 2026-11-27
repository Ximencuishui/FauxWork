const { call } = require('./utils/cloud');

App({
  globalData: {
    openid: '',
    user: null,
    cloudReady: false,
  },

  onLaunch() {
    if (!wx.cloud) {
      wx.showModal({ title: '基础库版本过低', content: '请升级微信后重试', showCancel: false });
      return;
    }
    wx.cloud.init({ env: wx.cloud.DYNAMIC_CURRENT_ENV, traceUser: true });
    this.globalData.cloudReady = true;
    this.ensureLogin();
  },

  ensureLogin() {
    if (this.globalData.openid) return Promise.resolve(this.globalData.openid);
    return call('user', 'login', {})
      .then((res) => {
        this.globalData.openid = res.openid;
        this.globalData.user = res.user;
        return res.openid;
      })
      .catch(() => '');
  },
});
