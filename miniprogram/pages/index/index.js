const { call } = require('../../utils/cloud');
const { getLocation } = require('../../utils/geo');

Page({
  data: {
    tab: 'buddy',
    list: [],
    loading: true,
    locationGranted: false,
  },

  onLoad() {
    wx.setNavigationBarTitle({ title: '假装上班' });
    this.loadList();
  },

  onPullDownRefresh() {
    const self = this;
    this.loadList().then(function () {
      wx.stopPullDownRefresh();
    });
  },

  switchTab(e) {
    this.setData({ tab: e.currentTarget.dataset.tab, list: [] });
    this.loadList();
  },

  loadList() {
    const self = this;
    this.setData({ loading: true });
    return getLocation()
      .then(function (location) {
        self.setData({ locationGranted: true });
        return call('feed', 'list', {
          type: self.data.tab,
          latitude: location.latitude,
          longitude: location.longitude,
        });
      })
      .catch(function () {
        self.setData({ locationGranted: false });
        return call('feed', 'list', { type: self.data.tab });
      })
      .then(function (res) {
        self.setData({ list: res.list || [], loading: false });
      })
      .catch(function () {
        self.setData({ list: [], loading: false });
      });
  },

  goDetail(e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id });
  },

  goPublish() {
    wx.navigateTo({ url: '/pages/publish/publish' });
  },

  goSafety() {
    wx.showModal({
      title: '线下安全提示',
      content: '见面请选择公共场所，告知朋友行程，不透露证件与财务信息。平台不提供用工或劳务派遣服务。',
      showCancel: false,
    });
  },
});
