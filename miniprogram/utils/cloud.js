function invoke(name, action, data, opts) {
  const loading = opts.loading === true;
  if (loading) wx.showLoading({ title: opts.loadingText || '处理中', mask: true });

  return wx.cloud
    .callFunction({ name: name, data: Object.assign({ action: action }, data || {}) })
    .then(function (res) {
      const result = res && res.result ? res.result : {};
      if (result.ok === false) throw new Error(result.message || '请求失败');
      return result.data || {};
    })
    .catch(function (err) {
      const message = err && err.message ? err.message : '网络异常，请稍后重试';
      if (!opts.silent) wx.showToast({ icon: 'none', title: message });
      throw err;
    })
    .then(
      function (value) {
        if (loading) wx.hideLoading();
        return value;
      },
      function (error) {
        if (loading) wx.hideLoading();
        throw error;
      },
    );
}

function call(name, action, data, options) {
  const opts = options || {};
  const app = typeof getApp === 'function' ? getApp() : null;
  if (!app || !app.ensureLogin || name === 'user') return invoke(name, action, data, opts);
  return app.ensureLogin().then(function () {
    return invoke(name, action, data, opts);
  });
}

module.exports = { call: call };
