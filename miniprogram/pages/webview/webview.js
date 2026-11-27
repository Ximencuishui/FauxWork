Page({
  data: { url: '' },

  onLoad(options) {
    const url = decodeURIComponent(options.url || '');
    wx.setNavigationBarTitle({ title: '扩展玩法' });
    this.setData({ url: url });
  },

  onLoadError() {
    wx.showToast({ icon: 'none', title: '页面加载失败' });
  },
});
