const { call } = require('../../utils/cloud');

Page({
  data: {
    openid: '',
    user: null,
    feeds: [],
    loading: true,
  },

  onLoad(options) {
    this.setData({ openid: options.openid || '' });
    wx.setNavigationBarTitle({ title: '用户主页' });
    this.load();
  },

  load() {
    const self = this;
    Promise.all([
      call('user', 'getDetail', { openid: this.data.openid }),
      call('feed', 'byUser', { openid: this.data.openid }),
    ])
      .then(function (res) {
        self.setData({ user: res[0].user, feeds: res[1].list || [], loading: false });
      })
      .catch(function () {
        self.setData({ user: null, feeds: [], loading: false });
      });
  },

  openChat() {
    const user = this.data.user;
    if (!user) return;
    wx.navigateTo({
      url: '/pages/chat/room?peer=' + this.data.openid + '&name=' + encodeURIComponent(user.nickName),
    });
  },

  goDetail(e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id });
  },

  report() {
    const openid = this.data.openid;
    wx.showModal({
      title: '举报此用户',
      editable: true,
      placeholderText: '请填写原因',
      success: function (res) {
        if (!res.confirm || !res.content) return;
        call('user', 'report', { targetType: 'user', targetId: openid, reason: res.content }).then(function () {
          wx.showToast({ title: '举报已提交，待处理' });
        });
      },
    });
  },

  block() {
    const openid = this.data.openid;
    wx.showModal({
      title: '拉黑这位用户',
      content: '拉黑后对方将无法与你聊天、邀请或查看你的发布。',
      success: function (res) {
        if (!res.confirm) return;
        call('user', 'block', { targetOpenid: openid }).then(function () {
          wx.showToast({ title: '已拉黑' });
          wx.navigateBack();
        });
      },
    });
  },
});
