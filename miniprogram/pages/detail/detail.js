const { call } = require('../../utils/cloud');

Page({
  data: {
    id: '',
    detail: null,
    loading: true,
  },

  onLoad(options) {
    this.setData({ id: options.id || '' });
    this.loadDetail();
  },

  loadDetail() {
    const self = this;
    call('feed', 'detail', { id: this.data.id })
      .then(function (res) {
        wx.setNavigationBarTitle({ title: res.detail.type === 'workspace' ? '工位详情' : '搭子详情' });
        self.setData({ detail: res.detail, loading: false });
      })
      .catch(function () {
        self.setData({ loading: false });
      });
  },

  openChat() {
    const detail = this.data.detail;
    if (!detail) return;
    wx.navigateTo({
      url: '/pages/chat/room?peer=' + detail.authorOpenid + '&name=' + encodeURIComponent(detail.authorName),
    });
  },

  invite() {
    const self = this;
    const detail = this.data.detail;
    call('social', 'invite', { targetOpenid: detail.authorOpenid }, { loading: true, loadingText: '发送中' })
      .then(function () {
        wx.showToast({ title: '邀请已发送' });
      })
      .catch(function () {
        self.setData({});
      });
  },

  goCheckin() {
    wx.setStorageSync('pendingWorkspaceId', this.data.detail._id);
    wx.switchTab({ url: '/pages/checkin/checkin' });
  },

  goUserDetail() {
    const detail = this.data.detail;
    if (!detail) return;
    wx.navigateTo({ url: '/pages/user-detail/user-detail?openid=' + detail.authorOpenid });
  },

  report() {
    const self = this;
    wx.showModal({
      title: '举报此内容',
      editable: true,
      placeholderText: '请填写原因',
      success: function (res) {
        if (!res.confirm || !res.content) return;
        call('user', 'report', {
          targetType: 'feed',
          targetId: self.data.id,
          reason: res.content,
        }).then(function () {
          wx.showToast({ title: '举报已提交，待处理' });
        });
      },
    });
  },

  block() {
    const detail = this.data.detail;
    if (!detail) return;
    wx.showModal({
      title: '拉黑这位用户',
      content: '拉黑后对方将无法与你聊天或查看你的发布。',
      success: function (res) {
        if (!res.confirm) return;
        call('user', 'block', { targetOpenid: detail.authorOpenid }).then(function () {
          wx.showToast({ title: '已拉黑' });
          wx.navigateBack();
        });
      },
    });
  },
});
