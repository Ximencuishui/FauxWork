const { call } = require('../../../utils/cloud');

Page({
  data: { chats: [], loading: true },

  onLoad() {
    wx.setNavigationBarTitle({ title: '消息' });
    this.load();
  },

  onShow() {
    this.load();
  },

  load() {
    const self = this;
    call('social', 'chatList', {})
      .then(function (res) {
        self.setData({ chats: res.chats || [], loading: false });
      })
      .catch(function () {
        self.setData({ loading: false });
      });
  },

  openRoom(e) {
    const chat = e.currentTarget.dataset.chat;
    wx.navigateTo({
      url:
        '/pages/chat/room?chatId=' +
        chat._id +
        '&peer=' +
        chat.peerOpenid +
        '&name=' +
        encodeURIComponent(chat.peerName || '搭子'),
    });
  },

  goHome() {
    wx.switchTab({ url: '/pages/index/index' });
  },
});
