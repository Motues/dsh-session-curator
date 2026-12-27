# 更新日志

> 格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)（`新增` = Added、`变更` = Changed、
> `移除` = Removed、`修复` = Fixed、`内部` = 只有贡献者感知的改动），版本号遵循[语义化版本](https://semver.org/lang/zh-CN/)。
>
> 每一条都写**用户能感知的变化**；纯内部的事情（构建、自检、CI、发布流程）收在各自的 `内部` 小节里。
> `scripts/release.mjs` 会按 `## [<版本>]` 这个标题格式取出对应小节，作为 GitHub Release 的正文 ——
> 发版时把 `Unreleased` 改成 `## [X.Y.Z] - YYYY-MM-DD` 再提交即可。

## [0.3.5] - 2026-12-27

### 修复

- **适配 DSH 0.4.0（`0.4.0-rc.1`）**：`engines.dsh` 是硬闸，0.3.4 声明的
  `>=0.2.0-rc.2 <0.3.1-0` 不认 `0.4.0-rc.1`，profile 启动会整条拒绝该插件，
  插件管理里只剩一个启用但没有行的空壳。这次把上界放宽到
  `>=0.2.0-rc.2 <0.4.1-0`，仍保留下界以内的旧版支持。
- **工作区目录改从默认环境读取**：DSH 0.4 的 `workspace` 存储域升到 v3，
  `Workspace.path` 已移除，主目录改为
  `workspaceRegistry.environments.mainDirectory(workspace.defaultEnvironmentId)`。
  投影缓存缺少 `cwd` 时，快照与 hover 卡片仍能显示会话原来的目录和分组标题；
  旧版没有 `environments` 时继续退回 `Workspace.path`。
- **物理删除在 0.4+ 改用官方 `workspaceRegistry.deleteSession()`**：由 DSH 负责停止相关工作、
  等待写锁释放、级联删除子会话 / 侧对话，并清掉持久化、归档、置顶与工作区记账。
  插件仍在调用前拒绝正在运行及当前正在使用的会话；删除成功后为根会话和每个被删子会话
  发送 `api-session/removed`，并清掉对应投影缓存。旧版 DSH 没有该接口时，继续走原来的
  “手工清三处记账再删目录”回退路径。

### 内部

- 按 `0.4.0-rc.1` 的升级指南与真实源码核对了一遍实际用到的 API 面：
  - 适用指南：`v0.4.0-alpha.1/workspace-environment`（已按上文迁移）、
    `v0.4.0-alpha.2/workspace-session-stop-session-ids`（只影响
    `workspace/session-stop` 监听器 / 用它停活动的删除实现；本插件改为调用官方删除，不监听它）。
    其余指南不涉及本插件使用的包、服务、事件或槽位（例如 `workspace-client-environments`
    只影响 `IWorkspaces` / `workspace/follow` 消费方，本插件两者都不用）。
  - 宿主侧 `connection.fetch.register()` / 共享信封、`workspaceRegistry` 的
    `list` / `archiveSession` / `unarchiveSession` / `pinSession` / `unpinSession` /
    `archivedSessionIds` / `pinnedSessionIds` / `detachSession`、`workspace/session-activity`
    瀑布形状、`api-session/removed` 的远程转发白名单都未变；会话目录布局
    `sessions/<slug>/<id>/session.v4.jsonl.zstd` 与投影缓存
    `storages/session_projcache/sessions/<id>.json` 仍在原位（真实 DSH_HOME 已只读确认）。
  - 客户端侧五个槽位与注册项 / owner props 仍在；`dsh-client-ui-primitives` 的 9 个组件与
    15 个图标、locale 的 `register(ns, dicts)` / `bind(ns)`、`__ModuleLoader__.load({id, factory})`
    契约以及与 `/client` 子路径等价的原包名解析都仍然成立；本次没有改客户端代码。
- `scripts/smoke.mjs` 新增两份临时 DSH_HOME 的回归断言：旧版 `Workspace.path` / 手工删除回退，
  以及 0.4 的 `environments.mainDirectory` / 官方删除（根 + 子会话通知、投影缓存、拒绝运行中）。
  当前自检计数：artifact 8/8、client 172/172、smoke 76/76、activation 19/19。
- `AGENTS.md` 的兼容性范围与删除语义同步到本次实现。

## [0.3.4] - 2026-12-12

### 修复

- **适配 DSH 0.3.0（`0.3.0-rc.1`）**：`engines.dsh` 是硬闸，0.3.3 声明的 `>=0.2.0-rc.2 <0.2.3-0`
  不认 `0.3.0-rc.1`，profile 启动会整条拒绝该插件（宿主半区与客户端半区一起消失，
  界面上看不出任何插件痕迹），所以升级 DSH 后插件就不见了。这次把上界放宽到
  `>=0.2.0-rc.2 <0.3.1-0`：按 `dsh-app-boot` 自己的 `satisfies(…, { includePrerelease: true })`
  演算，`0.3.0` 的整条预发布线和正式的 `0.3.0` 都落在范围内，`0.3.1` 及其预发布被挡在外面。
  **插件代码本身不需要改动**：用本机 `app.asar` 里的 `0.3.0-rc.1` 跑 `scripts/activation.mjs`，
  宿主半区正常 ACTIVE、10 条 `/api/session-curator/*` 路由全部登记并返回合法信封，
  19 条断言里只有 `engines.dsh` 那条红。

### 内部

- 逐项核对了 0.2.2 与 0.3.0-rc.1 两边我们真正依赖的 API 面，**均未变化**：
  - 宿主侧：`workspaceRegistry` 的全部方法与属性（`archiveSession` / `unarchiveSession` /
    `pinSession` / `unpinSession` / `list()` / `archivedSessionIds` / `pinnedSessionIds` /
    `detachSession`）、`workspace/session-activity` 瀑布的形状、`api-session/removed` 这条 relay；
  - 磁盘布局：`sessions/<slug>/<sessionId>/` 与 `storages/session_projcache/sessions/<id>.json`
    的路径没变（会话文件仍是 `<id>/session.v4.jsonl.zstd`，插件只 `stat` 目录、不解析会话内容）；
  - 客户端侧：五个槽位（`sidebar.workspaces.session.menu.item`、`shell.overlay`、`settings.section`、
    `sidebar.session.row.hover`、`sidebar.workspaces.session.row.action`）都还在，`replaceRisk` 均为
    `none`（可叠加），注册项仍是 `id` / `order` / `label` / `locale`；`ctx.slots.entries()` /
    `inject()` / `register()` 与 `locale.register(ns, dicts)` / `bind(ns)` 的签名不变；
  - `dsh-client-ui-primitives` 用到的 9 个组件与 15 个图标全部仍在导出里（`ui-primitives`
    在 0.2.3-alpha.2 改成 `immediately` 动态插件包，但 DSH 保留了「`require` 包根等于
    `require` 包根/`client`」的浏览器兼容承诺，本插件的束不用改 specifier）；
  - `window.__ModuleLoader__.load({id, factory})` 契约不变（`meta` 是可选字段，我们的束不提供）；
  - 我们全部样式都是内联 JS 对象 + `--dsw-alias-*` token，**没有**任何依赖 DSH 生成类名或
    DOM 层级的 CSS 选择器，所以 0.2.2-rc.2 的 CSS Modules 类名改动、
    0.2.3-alpha.2 的 list/factory 根元素改动都碰不到本插件；用到的 token 在
    `dsh-client-ui-theme` 的 `design-platform.css` / `base.css` 里仍全部定义。
- `AGENTS.md` 的兼容性一行同步成新的 `engines.dsh`。

## [0.3.3] - 2026-11-04

### 修复

- **适配 DSH 0.2.2（`0.2.2-rc.1`）**：`engines.dsh` 是硬闸，0.3.2 声明的 `>=0.2.0-rc.2 <0.2.2-0`
  不认 `0.2.2-rc.1`，profile 启动会整条拒绝该插件，插件管理里只留一句
  `dsh-session-curator@0.3.2 is incompatible with dsh 0.2.2-rc.1`。这次把上界放宽到
  `>=0.2.0-rc.2 <0.2.3-0`。**插件代码本身不需要改动**：用本机 `app.asar` 里的
  `0.2.2-rc.1` 跑 `scripts/activation.mjs`，宿主半区正常 ACTIVE、10 条 `/api/session-curator/*`
  路由全部登记并返回合法信封；同时逐项核对了我们真正依赖的 API 面（`workspaceRegistry`
  的方法与属性、`connection.fetch` 的注册与共享处理器、五个槽位的名字 / 注册项 / props（六个贡献）、
  `dsh-client-ui-primitives` 用到的 24 个导出、`__ModuleLoader__.load` 契约、
  app-boot 的 `engines` / 图标 / locale 读取规则），均未变化。

## [0.3.2] - 2026-10-23

### 修复

- **删除后的会话不再出现在侧边栏「未分组」里**：物理删除成功时，宿主会向所有已连接的客户端
  补发一条 DSH 自带的 `api-session/removed` 事件（官方 `session/disposed` 用的是同一条 relay）。
  此前插件的 `delete` 会先取消归档、再摘掉工作区记账，而客户端那份会话清单是连接时拉取的
  快照 —— 目录虽然删了，旧行却因为不再归档而重新可见、又因为失去工作区归属被
  `groupByWorkspace()` 收进「未分组」，看起来就像"删掉的会话跑到未分类里了"（从「已归档」
  页签删会话时最容易撞上）。现在客户端收到事件即从清单中删掉该行；被拒绝的项（运行中 /
  当前会话 / 未知 id）不会发这条事件，仍在磁盘上的会话不会被误删。

## [0.3.1] - 2026-10-17

### 修复

- **适配 DSH 0.2.1（`0.2.1-rc.2`）**：DSH 把 `engines.dsh` 当成硬闸 —— 插件声明的范围不认当前运行时，
  profile 启动就会**整条拒绝**（宿主半区与客户端半区一起消失，界面上看不出任何插件痕迹，
  只在插件管理日志里留一句 `Plugin dsh-session-curator@0.3.0 is incompatible with dsh 0.2.1-rc.2`）。
  0.3.0 声明的 `>=0.2.0-rc.2 <0.2.1-0` 恰好把 `0.2.1-rc.2` 挡在门外，所以升级 DSH 后插件就不见了。
  这次把范围放宽到 `>=0.2.0-rc.2 <0.2.2-0`。**插件代码本身不需要改动**：逐项比对过 0.2.0-rc.2 与
  0.2.1-rc.2 两边我们真正依赖的那点 API 面（`workspaceRegistry` 的全部方法与属性、
  `connection.fetch` 的注册与共享处理器、五个槽位的名字 / 注册项 / 传进来的 props、
  `dsh-client-ui-primitives` 用到的 24 个导出、客户端模块 loader 的 `__ModuleLoader__.load` 契约、
  设置外壳的导航图标表、app-boot 的 `engines` / 图标 / locale 读取规则、会话目录与投影缓存路径、
  `workspace/session-activity` 瀑布），全部一致。

### 内部

- `scripts/activation.mjs` 新增**兼容闸**：从本机 `app.asar` 读出正在跑的 DSH 版本
  （`dsh-app-boot` 自己的 `package.json`，正是 app-boot 比对时用的那一边），用抽出来的**真 semver**
  演一遍 `dsh-app-boot` 的 `satisfies()`，断言 `engines.dsh` 认得它。用 0.3.0 的旧范围跑会红：
  `FAIL engines.dsh admits the DSH runtime this activation just ran against`。
  以后升级 DSH 只需 `node scripts/activation.mjs`，不必等"装上去才发现插件不见了"。

## [0.3.0] - 2026-10-15

### 移除

- **回收站功能整体移除**：删除改成**物理删除** —— 会话目录与它的投影缓存直接从磁盘删掉，不可恢复。
  - 移除回收站页签、恢复、永久删除、按时间清理（7 / 30 / 90 天档位与自定义天数）以及回收站保留策略设置。
  - 移除删除成功后的「撤销」toast：物理删除没有可撤销的东西。
  - 移除五个端点（`trash` / `restore` / `purge` / `trash-stats` / `purge-older-than`），新增 `delete`；
    端点数从 14 条降到 **10 条**。
  - 删除 `src/host/trash.ts` 与 `src/host/retention.ts`（连同 `__trash.json` 的 schema 约定）。
  - `<DSH_HOME>/storages/session-manager/trash` 里**历史遗留**的软删除数据插件不再读写，也不会自动迁移
    或删除；需要时人工把 `trash/<sessionId>/` 搬回 `sessions/<slug>/<sessionId>/`。

### 变更

- 会话行 `⋯` 菜单的「删除会话」、行内删除按钮、批量删除与「整个工作区删除」统一走**物理删除确认弹窗**：
  正文写明「日志文件会从磁盘上彻底移除，无法恢复」，并提示**想以后还能找回请改用「归档」**；确认前必须
  勾选「我明白这无法撤销」。正在运行、以及当前正在使用的会话一律拒绝。
- 会话面板从 5 个页签降到 **4 个**：已归档 / 已置顶 / 磁盘占用 / 配置；排序去掉「删除时间」档。
- 磁盘占用视图不再区分「磁盘上 / 回收站里」，也不再给任何行打「在回收站」胶囊。
- 「归档」保持不变，它就是"留退路"的机制：同样能让会话从侧边栏消失，而且随时可以取消归档找回来。

### 内部

- **删除 CI**（`.github/workflows/ci.yml`）：发布前自己本地检查即可。原来那道"`lib/` 必须和
  `src/` 同步"的闸（CI 的第 4 步 `git diff --exit-code -- lib/`）挪到**发布前**：新增
  `scripts/lib-sync.mjs` 与 `pnpm run check:lib`，`prepublishOnly` 变成
  `node scripts/lib-sync.mjs && pnpm test` —— 改了 `src/` 忘了 `pnpm run build` 就发不出去。
  随之失去的自动检查：lockfile 与 `package.json` 是否一致（原来靠 `pnpm install --frozen-lockfile`）。
- 修掉一条只在 Linux 上挂的自检断言（`scripts/smoke.mjs` 的路径守卫，写死了 Windows 反斜杠，
  曾让 v0.2.0 那次 CI 跑成 `73/74`）；只动 `scripts/`，已发布的 0.2.0 内容不受影响。
- `scripts/smoke.mjs` 的临时 HOME 段落从"软删除语义"改成"物理删除语义"：目录真的没了、归档 / 置顶 /
  工作区三处记账清干净、正在运行与当前会话逐项拒绝、投影缓存一并删除。

## [0.2.0] - 2026-10-14

### 新增

- **侧边栏会话行 hover 卡片**补一节属于本插件的磁盘事实：体积 / 文件数 / 原目录 / 是否在回收站（宿主新增
  `describe` 端点，30 秒 TTL 缓存 + 并发去重）。
- **行内「移入回收站」按钮**：会话行 hover 时直接删，不必点开 `⋯` 再点一次；形状与官方归档 / 置顶按钮一致
  （16×16 朴素按钮、透明底，只换前景色）。
- **删除后的「撤销」提示**：软删除成功给 5 秒撤销机会，撤销走 `restore`；失败只把原因写在同一条提示里。
- `⋯` 菜单新增**复制路径** / **在资源管理器中显示**（新增 `open` 端点；路径**只能**由宿主算，客户端不传路径）。
- 会话面板新增**搜索框**与**时间过滤**（全部 / 最近 7 天），只影响显示 —— 计数、勾选与批量动作仍按整个页签算。
- 分组标题新增**「整个工作区」菜单**：一次归档 / 移入回收站的范围**跨三个页签**；工作区里有正在跑的会话时危险项禁用。
- **「运行中」胶囊**：宿主用官方 `workspace/session-activity` 判定，快照里给出 `activeSessionIds`，正在跑的会话
  在列表与工作区动作里都**预先禁用**危险项（不用等点下去才回一句"请先停止它"）。
- 新增**磁盘占用页签**（`usage` 端点，只读）：整机聚合 + 按工作区横条 + 「最占地方的会话」/「最久没打开的会话」
  两个榜单，榜单每行可直接归档；页签自带只重拉这一份数据的刷新按钮。
- **回收站保留策略**：保留天数下拉（7 / 30 / 90 天，或 1–3650 的自定义值）+ 「将删除 N 个会话 · X MB」预览
  （`trash-stats`）+ 「清理 N 天前」（`purge-older-than`）。**永不自动执行**：每次都要先看预览、再过一道
  需要勾"我明白这无法撤销"的确认弹窗。

### 变更

- 会话面板从 3 个页签扩成 **5 个**：已归档 / 已置顶 / 回收站 / 磁盘占用 / 配置。
- 配置页的**排序**从分段控件改成**下拉**（5 档：原顺序 / 标题 / 体积 / 创建时间 / 删除时间）；下拉的选中
  对勾由 `Menu` 画在**行尾**，与 DSH 自己的菜单一致。
- 「已归档」页签每行 `⋯` 菜单的第三项：原来的"永久删除"走的是 `purge`，而归档会话不在回收站 ——
  点下去**只会报"回收站里没有这个会话"**；现在改成真正可用的「移入回收站」（`trash`，随时能恢复）。
- 端点从 9 条涨到 **14 条**（新增 `describe` / `trash-stats` / `purge-older-than` / `usage` / `open`）。
- 包管理器从 npm 换成 **pnpm 11**：`pnpm-lock.yaml` 与 `pnpm-workspace.yaml` 进 git，`package-lock.json` 删除；
  贡献者命令相应改成 `pnpm install` / `pnpm run build`。

### 修复

- 磁盘占用榜单上**已归档**的会话右侧按钮仍然是「归档」—— 归档集合是幂等的，再点一次既不报错也不改变任何东西，
  只能被当成"点了没反应"；现在改成「取消归档」，并在动作完成后**重拉一次占用视图**（`usage` 不在快照里，
  不重拉那行的状态胶囊还是旧的）。
- 每次进设置页都会先空白、闪一下"读取中…"才出现会话：设置外壳每次进来都是**重新挂载**，快照从 `null` 起步。
  现在有一份模块级缓存（`src/client/snapshot.ts`），首帧直接画上一份，后台照常刷新；变更端点的回包也顺手写进缓存。
- 下拉的选中对勾画在文字**前面**（`MenuItemButton` 的 `icon` 位置固定），与 DSH 其它菜单不一致 —— 改到行尾。

### 内部

- 新增 **CI**（`.github/workflows/ci.yml`）：`pnpm install --frozen-lockfile` → `pnpm run check` → `pnpm test`
  → `git diff --exit-code -- lib/`。最后一道是"改了 `src/` 忘了重新构建 `lib/`"这个**静默事故**唯一的自动闸
  （构建是确定性的：同输入同字节）。runner 上没有 DSH，`activation.mjs` 会打印 SKIP —— 那一项只在真机上有效。
- `scripts/smoke.mjs` 在 `<DSH_HOME>/storages/workspace.json` **不存在**时降级成空表（CI runner / 没装过 DSH
  的机器），别的错误照旧抛；本仓库的断言不依赖真实数据。
- 引入 **Prettier**（`pnpm run format` / `format:check`，后者纳入 `pnpm run check`）：Tab 缩进、双引号、
  无尾逗号、`printWidth` 140、忽略 `lib/` 与 `*.md`。
- 新增 `CHANGELOG.md` 与 `scripts/release.mjs`（校验干净树 + 跑自检 + 比对 registry 上的 shasum → 打 tag
  并推送 → 用 `GITHUB_TOKEN` 调 REST 建 Release）。发布包不再带上 `scripts/`（`files` 白名单收细）。
- `__trash.json` 补上正式 schema 说明与 `version` 迁移约定（`src/host/trash.ts` 头部注释）。

## [0.1.2] - 2026-10-13

### 变更

- 源码转成 **TypeScript 多文件**（`src/`，宿主半区 `tsc`、客户端半区 esbuild 打回单文件），构建产物 `lib/`
  提交进仓库 —— 安装方仍然免构建、零运行时依赖。
- 新增配置项**分组默认状态**（展开 / 折叠）：没手动点过的文件夹跟随它，手动点过的保留手动状态。

### 修复

- 分组标题上的路径一长，右侧「全选」按钮会被挤窄、文字折成两行；现在按钮完全不参与收缩，路径自己截断。

## [0.1.1] - 2026-10-04

### 新增

- 设置页新增**会话管理**面板与**配置页**（默认页签 / 按工作区分组 / 侧边栏显示已归档 / 行内显示体积与文件数）。

### 修复

- 软删除不再在侧边栏「未分组」里留下幽灵行：删之前先归档（DSH 里唯一能让会话从所有分组面消失的机制），
  恢复时按 `__trash.json` 里的 `wasArchived` 照原样还原。

## [0.1.0] - 2026-10-04

### 新增

- 首个版本：会话行 `⋯` 菜单里的**删除会话**（软删除到回收站）+ 设置页的**已归档 / 已置顶 / 回收站**三个页签，
  按会话原来的工作区文件夹分组，支持恢复与永久删除；永久删除需要勾"我明白这无法撤销"。
- 确认弹窗（`shell.overlay`）与按会话原始目录归组的分组栏。

[Unreleased]: https://github.com/Motues/dsh-session-curator/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/Motues/dsh-session-curator/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Motues/dsh-session-curator/compare/v0.1.2...v0.2.0
[0.1.2]: https://github.com/Motues/dsh-session-curator/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/Motues/dsh-session-curator/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Motues/dsh-session-curator/releases/tag/v0.1.0
