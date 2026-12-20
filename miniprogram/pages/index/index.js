const { call } = require('../../utils/cloud');
const { getLocation } = require('../../utils/geo');

Page({
  data: {
    tab: 'buddy',
    list: [],
    recommend: [],
    loading: true,
    recommendLoading: false,
    locationGranted: false,
    hasMore: true,
  },

  onLoad() {
    wx.setNavigationBarTitle({ title: '假装上班' });
    this.loadList();
    this.loadRecommend();
  },

  onPullDownRefresh() {
    const self = this;
    Promise.all([this.loadList(), this.loadRecommend()]).then(function () {
      wx.stopPullDownRefresh();
      self.setData({});
    });
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading) this.loadList(true);
  },

  switchTab(e) {
    this.setData({ tab: e.currentTarget.dataset.tab, list: [], hasMore: true });
    this.loadList();
  },

  loadList(append) {
    const self = this;
    const skip = append ? this.data.list.length : 0;
    if (!append) this.setData({ loading: true });
    return getLocation()
      .then(function (location) {
        self.setData({ locationGranted: true });
        return { latitude: location.latitude, longitude: location.longitude };
      })
      .catch(function () {
        self.setData({ locationGranted: false });
        return {};
      })
      .then(function (loc) {
        return call('feed', 'list', Object.assign({ type: self.data.tab, skip: skip }, loc));
      })
      .then(function (res) {
        const list = append ? self.data.list.concat(res.list || []) : (res.list || []);
        self.setData({ list: list, hasMore: !!res.hasMore, loading: false });
      })
      .catch(function () {
        if (!append) self.setData({ list: [], hasMore: false, loading: false });
      });
  },

  loadRecommend() {
    const self = this;
    this.setData({ recommendLoading: true });
    return call('social', 'recommend', {})
      .then(function (res) {
        const list = res.list || [];
        self.setData({ recommend: list, recommendLoading: false });
        if (!wx.getStorageSync('recommendFeedbackAsked') && list.length) {
          wx.setStorageSync('recommendFeedbackAsked', true);
          wx.showModal({
            title: '每天 3 位搭子够吗？',
            content: '你的反馈会帮助我们调整推荐数量。',
            confirmText: '够了',
            cancelText: '希望更多',
            success: function (answer) {
              call('user', 'feedback', { adequate: answer.confirm ? 'yes' : 'no' }).catch(function () {});
            },
          });
        }
      })
      .catch(function () {
        self.setData({ recommend: [], recommendLoading: false });
      });
  },

  invite(e) {
    const self = this;
    const openid = e.currentTarget.dataset.openid;
    call('social', 'invite', { targetOpenid: openid }, { loading: true, loadingText: '发送中' })
      .then(function () {
        wx.showToast({ title: '邀请已发送' });
        self.setData({ recommend: self.data.recommend.filter(function (item) { return item.openid !== openid; }) });
      });
  },

  goUser(e) {
    wx.navigateTo({ url: '/pages/user-detail/user-detail?openid=' + e.currentTarget.dataset.openid });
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
