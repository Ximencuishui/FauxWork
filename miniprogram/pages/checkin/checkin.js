const { call } = require('../../utils/cloud');
const { getLocation } = require('../../utils/geo');
const { dateKey, shortDate, monthKeys, shiftDate } = require('../../utils/date');

Page({
  data: {
    today: null,
    month: '',
    monthDays: [],
    eventModal: false,
    currentEvent: null,
    loading: true,
    workspaceId: '',
  },

  onLoad() {
    wx.setNavigationBarTitle({ title: '打卡' });
    this.setData({ month: dateKey().slice(0, 7), workspaceId: wx.getStorageSync('pendingWorkspaceId') || '' });
    this.reload();
  },

  onShow() {
    if (this.data.today) this.reload();
  },

  reload() {
    const self = this;
    return Promise.all([call('checkin', 'today', {}), call('checkin', 'stats', { month: this.data.month })])
      .then(function (res) {
        self.setData({ today: res[0].today, monthDays: res[1].days, loading: false });
      })
      .catch(function () {
        self.setData({ loading: false });
      });
  },

  withLocation() {
    return getLocation().catch(function () {
      return null;
    });
  },

  clockIn() {
    const self = this;
    this.withLocation().then(function (loc) {
      const payload = { workspaceId: self.data.workspaceId };
      if (loc) {
        payload.latitude = loc.latitude;
        payload.longitude = loc.longitude;
      }
      call('checkin', 'clockIn', payload, { loading: true, loadingText: '打卡中' })
        .then(function (res) {
          wx.removeStorageSync('pendingWorkspaceId');
          self.setData({ workspaceId: '' });
          if (res.event) self.setData({ eventModal: true, currentEvent: res.event });
          wx.showToast({ title: res.verified ? '打卡成功 · 位置已校验' : '打卡成功 · 未校验位置' });
          self.reload();
        })
        .catch(function () {});
    });
  },

  clockOut() {
    const self = this;
    this.withLocation().then(function (loc) {
      const payload = {};
      if (loc) {
        payload.latitude = loc.latitude;
        payload.longitude = loc.longitude;
      }
      call('checkin', 'clockOut', payload, { loading: true, loadingText: '打卡中' })
        .then(function (res) {
          wx.showToast({ title: res.verified ? '下班打卡成功 · 位置已校验' : '下班打卡成功 · 未校验位置' });
          self.reload();
        })
        .catch(function () {});
    });
  },

  answerEvent(e) {
    const self = this;
    const event = this.data.currentEvent;
    const choiceId = e.currentTarget.dataset.id;
    call('checkin', 'answerEvent', { eventId: event.id, choiceId: choiceId })
      .then(function () {
        self.setData({ eventModal: false, currentEvent: null });
        self.reload();
      })
      .catch(function () {});
  },

  closeEvent() {
    this.setData({ eventModal: false, currentEvent: null });
  },

  noop() {},

  toggleQuest(e) {
    const self = this;
    call('checkin', 'toggleQuest', { questId: e.currentTarget.dataset.id })
      .then(function () {
        self.reload();
      })
      .catch(function () {});
  },

  changeMonth(e) {
    const step = Number(e.currentTarget.dataset.step);
    const month = this.data.month.split('-');
    const d = new Date(Number(month[0]), Number(month[1]) - 1 + step, 1);
    this.setData({
      month: d.getFullYear() + '-' + (d.getMonth() + 1 < 10 ? '0' : '') + (d.getMonth() + 1),
    });
    this.reload();
  },

  goReport() {
    wx.navigateTo({ url: '/pages/report/report' });
  },

  formatDay(key) {
    return shortDate(key);
  },

  onShareAppMessage() {
    return { title: '假装上班 · 今日战报', path: '/pages/checkin/checkin' };
  },
});
