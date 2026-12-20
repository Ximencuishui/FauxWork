const { call } = require('./utils/cloud');

App({
  globalData: {
    openid: '',
    user: null,
    cloudReady: false,
    loginPromise: null,
    loginError: '',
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
    if (this.globalData.loginPromise) return this.globalData.loginPromise;

    this.globalData.loginError = '';
    this.globalData.loginPromise = call('user', 'login', {}, { silent: true })
      .then((res) => {
        this.globalData.openid = res.openid;
        this.globalData.user = res.user;
        this.globalData.loginPromise = null;
        return res.openid;
      })
      .catch((err) => {
        this.globalData.loginPromise = null;
        this.globalData.loginError = '登录失败';
        wx.showModal({
          title: '登录失败',
          content: '请检查网络后重试。若持续失败，请稍后再进入小程序。',
          confirmText: '重试',
          success: (res) => {
            if (res.confirm) this.ensureLogin();
          },
        });
        throw err;
      });
    return this.globalData.loginPromise;
  },
});
