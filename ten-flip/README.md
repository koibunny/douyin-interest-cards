# 数字凑十翻牌

抖音兴趣卡与配套落地页，采用紫蓝粉极光与水晶玻璃牌面。两张牌数字之和为 10 即配对成功。

## 玩法与结构

兴趣卡试玩前 3 关，落地页承载 12 关完整游戏。局内状态保存在前端，本地保存最佳成绩与音频偏好；不声称兴趣卡与落地页共享存储。

- `src/pages/index/`：落地页主界面。
- `opencard/src/pages/index/`：兴趣卡主界面。
- `src/utils/number-game.ts` 与 `opencard/src/utils/number-game.ts`：游戏规则与进度工具。
- `src/utils/game-audio.ts` 与 `opencard/src/utils/game-audio.ts`：音频控制器。
- `server/src/card-data/`：CardData 接口与初始关卡数据。
- `feed/feed-card.json`：投放配置模板。

## 在自己的平台项目中使用

1. 准备抖音创作者账号并安装、登录官方 interest-card-cli。
2. 在创作者中心创建自己的兴趣卡，将其拉取到独立工作目录；保留该目录的平台绑定。
3. 将本仓库中需要的业务代码迁入自己的项目，保留其平台配置和应用 ID。不要复制他人的沙箱绑定。
4. 上传图片、短音效和自己的背景音乐，将代码中的平台 CDN 地址替换为自己的地址。
5. 配置自己的 `feed/feed-card.json`：替换 `AppID`、`CardAppID`，填写落地页分享地址及当前平台要求的发布字段。
6. 使用官方 CLI 同步、校验与预览。发布审核为独立步骤。

在已经绑定的项目目录内，按官方 CLI 规则运行：

```bash
interest-card-cli upgrade --check --json
interest-card-cli status --json
interest-card-cli push --json
interest-card-cli verify --full --json
interest-card-cli preview --json
```

依赖与构建运行在平台沙箱中。请使用 CLI 的依赖管理命令，不要将此源码副本当作已绑定的本地独立站点启动。

## 音频、进度与启动数据测试

测试使用 Node.js 内置测试器与模拟音频上下文，不需要平台登录。Node.js 24 可直接运行：

```bash
node --test checks/*.test.mjs
```

测试覆盖启动数据注入与回退、进度保存、播放事件、静音、偏好保存、重试及实例清理，不代替手机真机试听或平台验收。

## 素材与效果

- `art-source/`：极光背景、书法标题、水晶牌背/正面、新图标和五类短音效。
- `art-source/audio/synthesize.mjs`：五类玻璃铃音的合成源码。
- `delivery/`：兴趣卡、落地页、音乐设置、小屏和通关截图。
- [设计方案与历史验收](DESIGN.md)。

背景配乐仅保留原有平台托管地址；本仓库未附本地配乐文件。公开配置已移除原项目应用绑定和带 token 的分享链接。
