# 假装上班 · 投产前代码审计

**结论：当前不满足投产条件。** 工程可作为联调 / 内测候选，但在功能闭环、服务端一致性与发布验证方面仍有阻断项。

## 一、已执行的验证

| 检查 | 结果 |
|---|---|
| 小程序与云函数全部 JS 语法检查（`node --check`） | 通过 |
| `app.json` / `project.config.json` / sitemap / 云函数 package.json 解析 | 通过 |
| 页面路径与 tabBar 路径一致性 | 通过 |
| IDE lints（error / warning） | 0 |
| H5 原型 `npm run build` 与 8 项单测 | 通过（此前轮次） |
| 云端部署、真机调试、`geoNear` 实际行为、并发压测 | **未执行** |

## 二、说明书 5.1 功能对照

| 要求 | 状态 | 说明 |
|---|---|---|
| 微信一键登录 | 部分 | 仅静默获取 openid，无授权昵称/头像，无法修改昵称 |
| 首页两个子 Tab | 满足 | `pages/index` 已实现找搭子 / 假装去上班 |
| 发布找搭子 / 共享工位 | 满足 | `pages/publish` + `feed.publish` |
| 用户详情页 | **缺失** | 只有内容详情页内嵌作者摘要，`user.getDetail` 无页面调用 |
| 工位详情页 | 满足 | 复用 `pages/detail` |
| 站内简易聊天 | 部分 | 可收发文本，但拉黑未生效、无内容安全校验 |
| 基于定位的上下班打卡 | 部分 | 上班校验距离，下班未校验 |
| 打卡日历与本月统计 | 满足 | `pages/checkin` + `checkin.stats` |
| 举报与拉黑 | 部分 | 仅写入记录，无拦截/处置闭环 |
| 线下安全提示 | 满足 | 首页、详情、聊天均有提示 |
| 每日签到随机事件 | 满足 | 12 条事件、二选一、经验结算 |
| 打卡副本任务 | 满足 | 勾选经验可撤销 |
| 每日推荐搭子组队 | **缺失** | `social.recommend` 已实现但前端无入口 |
| 经验与徽章展示 | 满足 | `pages/profile`、`pages/report` |
| 今日战报 | 满足 | `checkin.report` 聚合 |

## 三、P0 投产阻断项

### 1. 拉黑没有实际生效

`user.block` 只写入 `blocks` 集合，`social.sendMessage` 与推荐/列表均未读取该集合。被拉黑者仍可发消息、仍可能出现在推荐里。

```113:120:cloudfunctions/user/index.js
    if (action === 'block') {
      const target = String(event.targetOpenid || '');
      if (!target || target === openid) return fail('参数错误');
      await db.collection('blocks').doc(openid + ':' + target).set({
        data: { openid: openid, targetOpenid: target, createdAt: db.serverDate() },
      });
      return ok({});
    }
```

```150:165:cloudfunctions/social/index.js
      if (!content) return fail('请输入内容');
      const chatId = [openid, peer].sort().join('_');
      try {
        await db.collection('chats').doc(chatId).get();
      } catch (e) {
        await db.collection('chats').doc(chatId).set({
          data: { members: [openid, peer], lastMessage: content, updatedAt: db.serverDate() },
        });
      }
      await db.collection('chats').doc(chatId).update({
        data: { lastMessage: content, updatedAt: db.serverDate() },
      });
      await db.collection('messages').add({
        data: { chatId: chatId, fromOpenid: openid, content: content, type: 'text', createdAt: db.serverDate() },
      });
      return ok({ chatId: chatId });
```

**修复**：`sendMessage` 前双向查询 `blocks`；`recommend` / `feed.list` 过滤双向拉黑关系；举报达到阈值时自动下架内容。

### 2. 下班打卡未做定位校验

说明书要求“基于定位的上下班打卡”。客户端传了坐标，云端 `clockOut` 完全忽略，导致可远程补卡。

```225:233:cloudfunctions/checkin/index.js
    if (action === 'clockOut') {
      const records = await getCheckins(openid, date);
      if (!records.some(function (r) { return r.type === 'in'; })) return fail('请先打卡上班');
      if (records.some(function (r) { return r.type === 'out'; })) return fail('今天已经打过下班卡了');
      await db.collection('checkins').doc(openid + ':' + date + ':out').set({
        data: { openid: openid, date: date, type: 'out', createdAt: db.serverDate() },
      });
      await addExp(openid, date, 'checkout:' + date, 10, '下班打卡');
      return ok({});
    }
```

**修复**：复用 `clockIn` 的工位距离校验；没有 `workspaceId` 时也要记录并展示 `verified:false`，并明确这是未校验打卡。

### 3. 用户档案创建存在并发重复与经验一致性风险

`ensureUser` 采用“先查后插”，无唯一 `_id` 约束；`addExp` 用 `get()` 异常判断存在性，查询失败时会重复发放经验；`removeExp` 删除流水与回退经验不在同一事务。

```32:52:cloudfunctions/user/index.js
async function ensureUser(openid) {
  let user = await findUser(openid);
  if (!user) {
    const doc = {
      openid: openid,
      nickName: '上班搭子',
      avatarUrl: '',
      bio: '',
      exp: 0,
      streak: 0,
      lastCheckInDate: '',
      badges: [],
      checkInDays: 0,
      createdAt: db.serverDate(),
      updatedAt: db.serverDate(),
    };
    const added = await db.collection('users').add({ data: doc });
    doc._id = added._id;
    user = doc;
  }
  return user;
}
```

**修复**：`users._id = openid`，用 `doc(openid).set({...}, {merge:true})` 或事务保证唯一；经验变更整体放入云数据库事务；`expLogs` 写入用固定 `_id` 幂等，不靠异常分支。

### 4. 每日推荐搭子模块未接入前端

`cloudfunctions/social/index.js` 的 `recommend` 动作没有前端调用，首页展示的是全部附近动态。说明书 6.3 的“每天只看 3 个”在产品中不存在。

**修复**：新增推荐页或在首页增加“今日推荐”入口，调用 `social.recommend`，并补回“3 个是否够”的反馈采集。

### 5. 用户详情页缺失

`user.getDetail` 云端存在，但前端无页面调用。说明书 5.1 的“用户详情页”未交付。

**修复**：新增 `pages/user-detail`，展示公开资料、徽章、发布列表、举报/拉黑入口。

### 6. H5 扩展入口是占位链接

```64:67:miniprogram/pages/profile/profile.js
  openH5() {
    wx.navigateTo({
      url: '/pages/webview/webview?url=' + encodeURIComponent('https://example.com/fauxwork/daily-event'),
    });
  },
```

**修复**：替换为真实 H5 地址并加入小程序后台 `web-view` 业务域名白名单；未配置时隐藏该入口。

### 7. 无云函数自动化测试与发布验证

仅有语法检查和原型单测，云函数行为（幂等、连续签到、邀请上限、拉黑拦截）没有自动化测试；未在微信云环境部署或真机跑通。

**修复**：为 `checkin` / `social` / `user` 增加集成测试；在测试环境完成 iOS / Android 真机冒烟后再发体验版。

## 四、P1 重要问题

| 问题 | 影响 | 建议 |
|---|---|---|
| 发布文本与聊天内容无 `msgSecCheck` | 违规内容风险，且举报无处置闭环 | 云函数写入前调用内容安全接口；举报后台可下架 |
| `geoNear` 的 `_.and()` 写法与地理索引未实机验证 | 附近列表可能直接报错 | 测试环境验证，失败则改为先取范围再客户端排序 |
| 登录失败被静默吞掉且不重试 | 后续所有云调用统一报身份错误 | `ensureLogin` 失败后展示重试入口 |
| 无昵称/头像设置 | 与“一键登录”和搭子身份感不符 | 接入 `getUserProfile` 或头像昵称能力 |
| 举报人收不到处理结果 | 安全功能不可感知 | 增加举报状态查询与模板消息 |
| 素材仍为 emoji 占位 | 与既定视觉方向不符 | 接入 P0 素材注册表 |
| 列表固定 20 条、无分页/下拉刷新 | 内容增长后不可达 | 增加 `skip` 分页与 `onReachBottom` |

## 五、投产门禁

按以下顺序完成后再复审：

1. 修复全部 P0 项，尤其是拉黑生效、下班定位校验、用户唯一性与经验事务。
2. 补 `pages/user-detail` 与每日推荐入口，补齐说明书 5.1 / 6.3 的功能闭环。
3. 为云函数补集成测试，覆盖重复打卡、重复邀请、任务撤销、拉黑拦截、跨日结算。
4. 配置真实 AppID、云环境、数据库索引、`web-view` 白名单，上传云函数。
5. iOS / Android 真机冒烟，验证定位授权/拒绝两条路径。
6. 用 5 位目标用户对生产构建再跑一次 15 分钟验收，确认战报分享与推荐数量反馈。

**当前判定：可联调，不可投产。**
