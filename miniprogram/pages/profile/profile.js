const { call } = require('../../utils/cloud');

Page({
  data: {
    profile: null,
    loading: true,
  },

  onLoad() {
    wx.setNavigationBarTitle({ title: '我的' });
    this.load();
  },

  onShow() {
    if (this.data.profile) this.load();
  },

  load() {
    const self = this;
    call('user', 'profile', {})
      .then(function (res) {
        self.setData({ profile: res.profile, loading: false });
      })
      .catch(function () {
        self.setData({ loading: false });
      });
  },

  editProfile() {
    const self = this;
    wx.showModal({
      title: '修改资料',
      editable: true,
      placeholderText: '一句话介绍自己',
      success: function (res) {
        if (!res.confirm || !res.content) return;
        call('user', 'updateProfile', { bio: res.content })
          .then(function () {
            wx.showToast({ title: '已保存' });
            self.load();
          })
          .catch(function () {});
      },
    });
  },

  goReport() {
    wx.navigateTo({ url: '/pages/report/report' });
  },

  goMine() {
    const self = this;
    call('feed', 'mine', {})
      .then(function (res) {
        wx.showModal({
          title: '我的发布',
          content: res.list.length ? res.list.map(function (item) { return '· ' + item.title; }).join('\n') : '还没有发布内容',
          showCancel: false,
        });
      })
      .catch(function () {});
  },

  openH5() {
    wx.navigateTo({
      url: '/pages/webview/webview?url=' + encodeURIComponent('https://example.com/fauxwork/daily-event'),
    });
  },
});
