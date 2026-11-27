const { call } = require('../../utils/cloud');

Page({
  data: {
    report: null,
    loading: true,
  },

  onLoad() {
    wx.setNavigationBarTitle({ title: '今日战报' });
    const self = this;
    call('checkin', 'report', {})
      .then(function (res) {
        self.setData({ report: res.report, loading: false });
      })
      .catch(function () {
        self.setData({ loading: false });
      });
  },

  copyText() {
    const r = this.data.report;
    if (!r) return;
    const text = [
      '假装上班 · ' + r.date + ' 今日战报',
      '今日经验 +' + r.expToday + ' · 累计 ' + r.totalExp + ' · Lv.' + r.level,
      '副本 ' + r.questsDone + '/' + r.questsTotal + ' · 连续 ' + r.streak + ' 天 · 组队 ' + r.invites + ' 位',
      r.eventFeedback || '',
      '已解锁徽章 ' + r.unlockedBadges + ' 枚',
    ]
      .filter(Boolean)
      .join('\n');
    wx.setClipboardData({ data: text });
  },

  goCheckin() {
    wx.switchTab({ url: '/pages/checkin/checkin' });
  },

  onShareAppMessage() {
    const r = this.data.report;
    return {
      title: r ? '今天我假装上班得了 +' + r.expToday + ' EXP' : '假装上班',
      path: '/pages/checkin/checkin',
    };
  },
});
