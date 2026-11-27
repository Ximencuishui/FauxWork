const { call } = require('../../../utils/cloud');

Page({
  data: {
    chatId: '',
    peer: '',
    name: '搭子',
    messages: [],
    input: '',
    scrollTo: '',
  },

  onLoad(options) {
    wx.setNavigationBarTitle({ title: decodeURIComponent(options.name || '搭子') });
    this.setData({
      chatId: options.chatId || '',
      peer: options.peer || '',
      name: decodeURIComponent(options.name || '搭子'),
    });
    this.load();
  },

  load() {
    const self = this;
    const payload = this.data.chatId ? { chatId: this.data.chatId } : { peer: this.data.peer };
    call('social', 'messages', payload)
      .then(function (res) {
        const messages = res.messages || [];
        self.setData({
          messages: messages,
          chatId: res.chatId || self.data.chatId,
          scrollTo: messages.length ? 'msg-' + (messages.length - 1) : '',
        });
      })
      .catch(function () {});
  },

  onInput(e) {
    this.setData({ input: e.detail.value });
  },

  send() {
    const self = this;
    const text = this.data.input.trim();
    if (!text) return;
    call('social', 'sendMessage', { peer: this.data.peer, content: text }, { loading: true, loadingText: '发送中' })
      .then(function (res) {
        self.setData({ input: '', chatId: res.chatId || self.data.chatId });
        self.load();
      })
      .catch(function () {});
  },
});
