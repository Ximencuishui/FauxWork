# 假装上班 · 小程序生产工程部署说明

本目录在 H5 原型验证基础上，按说明书 5.1 落地微信小程序 MVP。原型保留在 `src/`，生产代码位于 `miniprogram/` 与 `cloudfunctions/`。

## 1. 目录

```
miniprogram/                 小程序前端
├── pages/index              首页：找搭子 / 假装去上班 双 Tab
├── pages/publish            发布找搭子 / 共享工位
├── pages/detail             用户 / 工位详情，聊天、邀请、打卡、举报、拉黑
├── pages/checkin            上下班打卡、事件、副本、月历
├── pages/report             今日战报
├── pages/chat               站内聊天列表与会话
├── pages/profile            我的资料、经验、徽章
├── pages/webview            OhMyGame H5 模块嵌入
└── utils                    云函数调用、日期、定位
cloudfunctions/
├── user                     登录 / 资料 / 徽章 / 拉黑 / 举报
├── feed                     发布 / 附近列表 / 详情
├── checkin                  打卡 / 事件 / 副本 / 统计 / 战报
└── social                   推荐 / 邀请 / 聊天
```

## 2. 接入前配置

1. 用微信开发者工具打开项目根目录，替换 `project.config.json` 中的 `appid`。
2. 在开发者工具云开发控制台创建环境；代码使用 `wx.cloud.DYNAMIC_CURRENT_ENV`，需确保当前环境已绑定。
3. 为每个云函数目录右键「上传并部署：云端安装依赖」。
4. 在小程序后台配置 `web-view` 业务域名白名单，才能打开 OhMyGame 的 H5 链接。
5. 定位权限文案已在 `app.json` 中声明；若用户拒绝定位，首页按发布时间展示、打卡标记为未校验。

## 3. 数据库集合与索引

| 集合 | 用途 | 建议索引 |
|---|---|---|
| `users` | 用户资料、经验、连续天数、徽章 | `openid` 唯一 |
| `feeds` | 找搭子 / 共享工位发布 | `type + status`、`location` 地理索引、`openid` |
| `checkins` | 上下班打卡记录 | `openid + date + type` |
| `expLogs` | 经验流水，防止重复发放 | `_id` 由 `openid:key` 保证唯一、`openid + date` |
| `questLogs` | 当日副本完成情况 | `openid + date` |
| `eventAnswers` | 当日事件选择 | `_id` 由 `openid:date` 保证唯一 |
| `invites` | 组队邀请 | `fromOpenid + date`、`fromOpenid + toOpenid + date` |
| `chats` | 会话 | `members` 数组索引、`updatedAt` |
| `messages` | 消息 | `chatId + createdAt` |
| `reports` | 举报记录 | `status + createdAt` |
| `blocks` | 拉黑关系 | `_id` 由 `openid:targetOpenid` 保证唯一 |
| `rateLimits` | 原子频率限制（邀请/消息/发布/举报/反馈） | `_id` 由 `openid:action:window` 保证唯一；`createdAt` 到期清理 |

`feeds.location` 使用 `db.Geo.Point(经度, 纬度)` 写入，列表查询使用 `_.geoNear`，半径 5km；工位打卡校验距离 300m。`geoNear` 不可用时降级为分块扫描 + 服务端距离过滤，可正确处理超过 100 条的分页。

## 4. 与原型的对应关系

| 原型模块 | 生产实现 |
|---|---|
| 每日签到随机事件 | `checkin.clockIn` 返回按日期确定性抽取的事件，`checkin.answerEvent` 结算经验 |
| 打卡副本任务 | `checkin.today` / `checkin.toggleQuest`，经验流水可撤销 |
| 每日 3 个推荐搭子 | `social.recommend` 服务端按日期洗牌，`social.invite` 限制每日 3 次 |
| 今日战报 | `checkin.report` 聚合经验、任务、连续天数、邀请与徽章 |
| 徽章 | `user` 与 `checkin` 中的统一规则，解锁后持久保存在 `users.badges` |

## 5. 验收清单

- [ ] 微信一键登录后自动生成用户档案。
- [ ] 首页两个子 Tab 可切换，拒绝定位时仍可浏览。
- [ ] 发布找搭子 / 共享工位后，列表与详情可见。
- [ ] 打卡上班、选择事件、勾选任务、下班打卡全链路可用；重复操作不重复发经验。
- [ ] 月历统计与今日战报数据一致。
- [ ] 推荐 3 位搭子、邀请上限 3 次、组队经验 +30。
- [ ] 站内聊天可发送与查看历史。
- [ ] 详情页可举报与拉黑，安全提示可见。
- [ ] `web-view` 域名白名单生效，H5 模块可打开。

## 6. 边界

不实现支付、零工交易与结算、企业认证、复杂推荐算法、虚拟商城、第三方 IM / 地图 SDK，以及任何形式的用工或劳务派遣。所有用户身份均为双向流动，不区分雇主与求职者。

## 7. 未执行项

当前已完成代码工程、语法检查、H5 构建与 8 项原型单测、13 项云函数集成测试（见 `AUDIT.md`）。真实微信环境部署、云函数上传、数据库索引创建、内容安全接口权限、`web-view` 业务域名配置、真机调试与体验版发布需在具备 AppID 与云环境权限的开发者工具中完成，本次未执行，不能视为已上线验证。
