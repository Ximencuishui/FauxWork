const ALLOWED_HOSTS = [];

function isAllowed(raw) {
  const match = /^https:\/\/([a-z0-9.-]+)(?::443)?(?:\/|$)/i.exec(String(raw || ''));
  return !!match && ALLOWED_HOSTS.indexOf(match[1].toLowerCase()) >= 0;
}

Page({
  data: { url: '' },

  onLoad(options) {
    let url = '';
    try {
      url = decodeURIComponent(options.url || '');
    } catch (e) {
      url = '';
    }
    if (!isAllowed(url)) {
      wx.showToast({ icon: 'none', title: '页面地址未配置或不在白名单' });
      this.setData({ url: '' });
      return;
    }
    wx.setNavigationBarTitle({ title: '扩展玩法' });
    this.setData({ url: url });
  },

  onLoadError() {
    wx.showToast({ icon: 'none', title: '页面加载失败' });
  },
});
