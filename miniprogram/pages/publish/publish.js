const { call } = require('../../utils/cloud');
const { chooseLocation } = require('../../utils/geo');

Page({
  data: {
    type: 'buddy',
    title: '',
    description: '',
    tags: '',
    location: null,
    locationName: '',
    capacity: '1',
    submitting: false,
  },

  onLoad() {
    wx.setNavigationBarTitle({ title: '发布' });
  },

  switchType(e) {
    this.setData({ type: e.currentTarget.dataset.type });
  },

  onInput(e) {
    this.setData({ [e.currentTarget.dataset.field]: e.detail.value });
  },

  pickLocation() {
    const self = this;
    chooseLocation()
      .then(function (res) {
        self.setData({
          location: { latitude: res.latitude, longitude: res.longitude },
          locationName: res.name,
        });
      })
      .catch(function () {
        wx.showToast({ icon: 'none', title: '已取消选点' });
      });
  },

  submit() {
    const self = this;
    const data = this.data;
    if (!data.title.trim() || !data.description.trim()) {
      wx.showToast({ icon: 'none', title: '请填写标题和描述' });
      return;
    }
    if (!data.location) {
      wx.showToast({ icon: 'none', title: '请选择位置' });
      return;
    }
    this.setData({ submitting: true });
    call(
      'feed',
      'publish',
      {
        type: data.type,
        title: data.title.trim(),
        description: data.description.trim(),
        tags: data.tags
          .split(/[,，\s]+/)
          .map(function (t) {
            return t.trim();
          })
          .filter(Boolean)
          .slice(0, 5),
        latitude: data.location.latitude,
        longitude: data.location.longitude,
        locationName: data.locationName,
        capacity: Number(data.capacity) || 1,
      },
      { loading: true, loadingText: '发布中' },
    )
      .then(function () {
        wx.showToast({ title: '发布成功' });
        setTimeout(function () {
          wx.navigateBack();
        }, 600);
      })
      .catch(function () {
        self.setData({ submitting: false });
      });
  },
});
