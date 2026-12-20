const { call } = require('../../utils/cloud');

const H5_URL = '';

Page({
  data: {
    profile: null,
    loading: true,
    h5Enabled: !!H5_URL,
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
      title: '修改介绍',
      editable: true,
      placeholderText: '一句话介绍自己',
      success: function (res) {
        if (!res.confirm || !res.content) return;
        call('user', 'updateProfile', { bio: res.content }).then(function () {
          wx.showToast({ title: '已保存' });
          self.load();
        });
      },
    });
  },

  editName() {
    const self = this;
    wx.showModal({
      title: '修改昵称',
      editable: true,
      placeholderText: '最多 20 个字',
      success: function (res) {
        if (!res.confirm || !res.content) return;
        call('user', 'updateProfile', { nickName: res.content }).then(function () {
          wx.showToast({ title: '已保存' });
          self.load();
        });
      },
    });
  },

  onChooseAvatar(e) {
    const self = this;
    const app = getApp();
    const filePath = e.detail && e.detail.avatarUrl;
    if (!filePath || !app.globalData.openid) return;
    wx.cloud
      .uploadFile({ cloudPath: 'avatars/' + app.globalData.openid + '.png', filePath: filePath })
      .then(function (res) {
        return call('user', 'updateProfile', { avatarUrl: res.fileID });
      })
      .then(function () {
        self.load();
      })
      .catch(function () {
        wx.showToast({ icon: 'none', title: '头像上传失败' });
      });
  },

  showReports() {
    call('user', 'reportList', {}).then(function (res) {
      const statusText = { pending: '待处理', resolved: '已处理', rejected: '已驳回' };
      const content = (res.list || []).length
        ? res.list.map(function (item) { return '· ' + item.targetType + ' · ' + (statusText[item.status] || item.status); }).join('\n')
        : '还没有提交过举报';
      wx.showModal({ title: '我的举报', content: content, showCancel: false });
    });
  },

  goReport() {
    wx.navigateTo({ url: '/pages/report/report' });
  },

  goMine() {
    call('feed', 'mine', {}).then(function (res) {
      wx.showModal({
        title: '我的发布',
        content: res.list.length ? res.list.map(function (item) { return '· ' + item.title; }).join('\n') : '还没有发布内容',
        showCancel: false,
      });
    });
  },

  openH5() {
    if (!H5_URL) {
      wx.showToast({ icon: 'none', title: '扩展玩法尚未配置' });
      return;
    }
    wx.navigateTo({ url: '/pages/webview/webview?url=' + encodeURIComponent(H5_URL) });
  },
});
