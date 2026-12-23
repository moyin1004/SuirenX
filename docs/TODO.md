# 当前待办

2026-10-23：`codex/fix-details` 处理未发布细节修正，产品版本保持 v0.1.4。音箱图标和同步设置精修已完成原稿与 Android/iOS 同步及双端构建；总览/资产页常驻刷新按钮已移除，失败重试回归通过，见 [页头记录](history/roadmap-execution.md#2026-10-23移除总览与资产页常驻刷新未发布)；同步页新增服务器只读展示、紧凑状态卡片、卡片内同步按钮与三项等高指标，中英文模拟器专项回归通过。见 [图标记录](history/roadmap-execution.md#2026-10-23音箱图标修正未发布)与 [同步页记录](history/roadmap-execution.md#2026-10-23同步设置精修未发布)；2026-10-26 已保留数据覆盖安装到实体 Android（0.1.4 / Build 14）并确认启动，iPhone/iPad 尚未更新。

## v0.1.5：已发布，剩余补验

范围见 [版本规划](prd/roadmap.md#v015首页分组统计与工具开关已实现待补验)。2026-11-13 已创建并切换 `codex/v0.1.5`，保留此前需求草稿。唯一 OpenDesign 主稿已更新至 Version 96 并实际预览；Android/iOS 已实现首页仅服役中、当前分组日均成本、设置页按工具选择使用方式；Web 同步首页名称及统计。共享产品版本为 `0.1.5`；2026-12-13 已提交到 `codex/v0.1.5`（`a5f4993`）并以 `d852c31` 合并 `feat/dsh-plugins-config-sync`。2026-12-14 已 squash 合并到 main（`bb13955`）并发布 [v0.1.5](https://github.com/moyin1004/SuirenX/releases/tag/v0.1.5)：Android 正式包 `0.1.5 / 1000801`，配置同步插件 0.7.6；远端与本地分支只保留 main。验证见 [执行记录](history/roadmap-execution.md#2026-11-13v015首页分组统计与工具开关)。

2026-11-13 补查：单独启动 iPhone 17 Pro / iPad Pro 13-inch（均为 iOS 26.5），等待系统就绪后关闭并行测试，双端各 1 项停用/重启/重新启用/首页偏好保持回归通过。原 Mach -308 启动失败未复现，根因未确认；没有重置设备或修改系统服务。
- [ ] 新工具选项补验双语、窄屏及大字号的视觉布局；统一「工具设置」入口和三种使用方式已在 Android 5 项、iPhone/iPad 各 1 项回归通过，真实 iPhone/iPad 选项页截图已核对。首页不放控制项，590 项双语资源检查通过。
- [ ] 按后续授权推送、发布及更新个人 iPhone/iPad。2026-11-28 已将 v0.1.5 / Build 15 开发包保留数据覆盖安装至个人 Android 手机，25 条资产、2 条用品及同步恢复记录安装前后逐项一致，冷启动通过；未发布或部署。

## v0.1.4：已发布，剩余补验

2026-10-20：`codex/v0.1.4` 已实现三端中英文资源、语言选择、错误映射、复数与日期/CNY 格式化。Android 13+ 使用系统应用语言，旧系统使用本地偏好；iOS/iPadOS 使用系统 App 语言；Web 选择仅在当前浏览器保存。辅助字号视觉收口、Android 语言切换/草稿保留与资产/设置回归、iPhone/iPad 双语 UI 和 Web 390 px 表单保留已完成。2026-10-21 已完成实体 Android 保留数据升级、[v0.1.4 正式签名发布](https://github.com/moyin1004/SuirenX/releases/tag/v0.1.4)和配套服务端部署；正式 Android 为 `0.1.4 / 1000701`，个人设备保留 Debug 渠道 `0.1.4 / 13`。实体 iPhone/iPad 本轮未更新。范围见 [版本规划](prd/roadmap.md)，证据见 [实施记录](history/roadmap-execution.md#2026-10-20v014-多语言支持)。

- [ ] 在 Android 12 及以下设备验证语言选择的持久化、跟随模式和系统升级后偏好接续；匹配规则单测与低版本代码编译已通过，当前运行时切换证据来自 Android API 36 模拟器与实体设备。
- [ ] 实体 iPhone/iPad 保留数据升级并试用两种语言，补验系统设置返回及大字号/旋转/分屏；Android API 36 实体设备的中英文切换、跟随系统、草稿和 1.3 倍字号已通过，其他平台的模拟器证据不替代实体设备验收。

## v0.1.3：已发布，剩余补验

2026-10-18：已完成 review、最终门禁、实体 Android/iPad 保留数据覆盖安装、服务端配套升级和 [v0.1.3 签名发布](https://github.com/moyin1004/SuirenX/releases/tag/v0.1.3)。Android 正式包为 `0.1.3 / 1000601`，签名、构建追溯、上一正式版升级与发布附件重新下载均已独立核验。iOS/iPadOS 源码随版本交付，继续本机签名安装，未发布公开 IPA/TestFlight/App Store。详见 [发布记录](history/roadmap-execution.md#v013-正式发布与配套部署)。

2026-10-17：`codex/v0.1.3` 已完成当前 Android 功能的 SwiftUI 原生通用实现：资产、用品期限、统计、45 个稳定图标、筛选搜索排序、主题、独立账号/服务器、Android JSON v1 备份恢复、本地 SQLite 与显式增量同步/冲突处理。iPad 侧栏、横竖屏、真实系统窗口缩窄与草稿保持、最大动态字号已在现有模拟器运行验收。执行证据与限制见 [iOS 实施记录](history/roadmap-execution.md#2026-10-17v013-原生-ios-与-ipad)。

截至 2026-10-17，21 项 Swift 核心测试（含隔离真实 Go HTTP）通过；iPad 整套 6 项原生 UI 通过，iPhone 5 项通过、iPad 专用项跳过。后续单独复跑确认双端注册连跑触发的隔离服务限流，不改服务规则；最终全屏截图补验与设备架构 Release 编译通过。原 OpenDesign 唯一原稿已先更新/预览；没有重复下载运行时，也没有执行先前被自动审批拒绝的系统服务重启。该阶段尚未发布或部署；本版正式发布、24 项核心测试和生产上线见首段记录。

2026-10-18 的背景、主标题、Android 设置分组和资产标签筛选图标反馈已完成原稿更新及模拟器验收，见 [UI 修正记录](history/roadmap-execution.md#同日补充v013-背景主标题与设置分组完成) 与 [标签筛选记录](history/roadmap-execution.md#资产标签入口收起为右侧图标)。本版实体 Android/iPad 已保留数据覆盖安装，实际版本与发布验收见本节首段。

iOS 设置首页整栏点击已修复：7 栏空白与内边距均可导航，iPhone / iPad 模拟器合计 42 次点击与返回回归通过，双端截图已检查。最新代码已覆盖安装到实体 iPad；上述整栏交互证据来自模拟器，见 [执行记录](history/roadmap-execution.md#ios-设置首页整栏点击)。

- [ ] 归档卖出价格的个人实体设备完整业务交互：本地迁移、备份、隔离跨端同步及 iPhone/iPad 模拟器已通过；实体 Android/iPad 已覆盖安装，服务端 003 迁移和能力声明已上线。隔离 Android 正式包已验证旧版数据升级、归档后保存卖出价与卡片显示；个人手机/iPad 上填写、零元、清空与恢复归档的完整交互仍待补验，见 [发布记录](history/roadmap-execution.md#v013-正式发布与配套部署)。
- [ ] 完成实体 iPhone/iPad 完整运行验收：已有 Personal Team 签名的实体 iPad 已保留原有资产更新至 `0.1.3 / 1.0.11`，安装、启动与真实总览/侧栏截图通过。实体完整业务流程、旋转/分屏/大字号及 iPhone 安装仍待覆盖；模拟器与设备架构编译不替代这些证据。
- [ ] 在实体设备观察系统后台多周期、低内存恢复与长期同步；后台间隔只是请求时机，不能保证准点执行。
- [ ] 实体 Android 手机复验服务器地址新流程：已先更新唯一 OpenDesign 主稿并实现与 iOS 一致的服务器列表、添加弹层、分组详情及删除确认；Debug、15 项设置单测、9 项设置 UI 回归和 360 dp / 1.3 倍字号下 4 项服务器交互通过，浅深色截图已核对。已随本版覆盖安装到实体手机；服务器地址完整交互仍待真机复验，见 [执行记录](history/roadmap-execution.md#android-服务器地址对齐-ios)。
- [ ] 补验实体 iPad 关于页与其它正式分发设备：Android 实体 Debug 关于页已核对 `0.1.3 / 11`、短 SHA 和打包时间；隔离正式 Android 关于页核对实际发行版本/Build，并确认隐藏开发追溯信息。iPad 最新包安装与启动通过，实体关于页截图仍待补验。个人手机保留 Debug 签名与数据，没有卸载切换正式签名。

**v0.1.2 已于 2026-10-15 发布并完成服务器部署**（Android 版本 0.1.2 / versionCode 3），下载见 [GitHub Release](https://github.com/moyin1004/SuirenX/releases/tag/v0.1.2)。服务器部署按维护者后续指令单独执行；原稿、浏览器、设备及阶段 A 剩余可靠性验收继续追踪。范围见 [版本规划](prd/roadmap.md)，发布与部署证据见 [执行记录](history/roadmap-execution.md)。本文件聚焦剩余事项，保留必要的验收边界。

## v0.1.2：已发布，剩余补验

2026-10-15：维护者在两项 review 问题修复后明确要求发布。PR #7 已 squash 合并到 main，tag `v0.1.2` 与正式 Release 已发布；Android 签名 APK、SHA-256 与证书摘要已上传并重新下载比对。后续服务端独立部署已完成，以下原稿一致性与剩余交互验收如实保留，不因发布部署而标记为完成。

2026-10-15 发布前 review 发现的两项问题已修复：认证限流缓存改为固定长度键，配置传输上限支持 JSON 最坏转义；新增回归先复现失败、修复后通过，Go 全量测试通过。复现、修复和后续部署证据见 [执行记录](history/roadmap-execution.md#2026-10-15v012-发布前-review暂缓发布)。源码与服务端现已更新，下列交互验收继续保留。

2026-10-12：维护者确定本版本主要修复实际使用中遇到的 bug 和体验问题，范围见 [版本规划](prd/roadmap.md)。功能分支 `feat/v0.1.2` 现已合并到 main；已有 Web 表单提交修复记录见 [实施记录](history/v0.1.1-web-implementation.md)。认证限流、配置上限和审计日志分别保留验收与实际部署状态。

首批四项 Android 修复及总览卡片视觉优化已完成代码、原 OpenDesign 预览及模拟器验收；完整证据见 [执行记录](history/roadmap-execution.md#2026-10-12v012-首批-android-体验修复)。Web 改动已随源码发布，实际部署与剩余验收独立记录。

2026-10-13：精简资产计数文案，「全部」包含归档，标题总数统一包含全部资产。已覆盖安装到维护者授权的真实手机并复验约 359 dp 下的总览比例/金额、归档搜索与只读详情、金额单行。后续修正名称继承额外字距造成的临界溢出，真机截图确认可完整容纳的中英文混合名称静止，回归覆盖短名称适配与长名称溢出；未修改手机上的业务数据。

- [ ] Android 账号页：原稿与 Android 已加入密码框右侧眼睛按钮、框下实际注册规则并移除 UTF-8 提示；客户端 8–72 个可打印 ASCII 校验与已有服务端规则一致，旧密码登录兼容。Debug 构建、15 项设置单测及 1 项模拟器交互回归通过。原稿视觉、规则与键盘切换已验收；浏览器鼠标点按眼睛按钮尚未通过，保留复验。实体手机已安装当前构建，账号交互复验仍待完成；服务端规则已于 2026-10-15 部署。详见执行记录。
- [ ] 设置首页：已保留带当前状态的唯一「同步设置」入口；按后续反馈将紧凑卡片上下留白从 4 dp 回调到 8 dp，单项基础约 64 dp、双项约 113 dp，左右外留白仍为 16 dp。原稿 66/114 px 高度、原宽度与模拟器 360 dp 实际效果已检查，Debug 构建通过。本轮已覆盖安装手机并确认启动，实体交互复验待完成，见执行记录。
- [ ] 资产立体图标：原稿与 Android 已同步为 45 个图标（28 张 Fluent Emoji PNG、17 个原创矢量），新增显示器、电源、硬盘、净化器、扫地机器人等 16 个消费电子产品；手机/平板独立，通用「物品」第一位且为新建默认。保留五列 54 dp 图块/40 dp 图片及紧凑分类。Debug 构建、33 项资产单测通过，4 项选择器交互在约 411 dp 与 360 dp 均通过，新图标、长列表滚动、确认重开与浅/深色截图已检查。本轮 45 图标版本已覆盖安装手机并确认启动，实体交互复验待完成。包体和逐轮验证见执行记录。
- [ ] 资产页单行操作区：原稿与 Android 已合并状态筛选、搜索和排序，移除重复标题/筛选摘要；排序菜单包含字段与显式升降序，关闭搜索保留查询及生效提示。Debug 构建和 8 项资产页交互回归通过，359 dp 下同排截图已检查。已安装实体手机，交互复验待完成，详见执行记录。
- [ ] 实体设备继续复验切页闪烁与状态保留、期限日期框宽度、退役日历；大字体、横屏仍待覆盖。

## v0.1.1（已发布）

服务端 API、管理基础与响应式 Web 客户端已实现。除既有资产/用品和冲突验收外，现已在原 OpenDesign 稿及实际 Web 客户端补齐配置读取 path、服务器新账号注册开关、API token 名称与授权配置编辑。独立临时 SQLite/本机浏览器实测 path 展示与复制、注册开关启停、token 名称/范围更新后的列表状态、过期提示和撤销 UI；390 px 下全部七个路由无页面横向溢出，资产、用品、配置和 Token 新建表单均无对话框横向溢出。普通账号 UI 不显示受限管理入口，直接导航管理页被拒绝。随后部署新版服务并验证 Supervisor、HTTPS 健康接口及线上嵌入资源。未对正式数据库写入验收数据。剩余表单变体、加载状态和发布安全/回滚验收见下方。

- [x] 更新既有 `suirenx-asset-ui-redesign` 项目的 `suirenx-asset-redesign.html`，覆盖 Web 业务、超管、通用配置文件和 API token 流程。维护者已确认 brief：发布产品、小型多页网站、精致科技感；2026-10-03 已恢复读取原稿并在原型中实测 Web 演示工作区和资产列表渲染。
- [x] 重做 Web 工作区账号切换器：只在总览、资产、用品期限和冲突页显示，受限管理页不显示；自定义菜单区分管理员自身与其它账号，保留标签页选择，并支持停用态、点击外部和 Escape 关闭。OpenDesign 原型交互与受限页均已核对，更新已部署。
- [x] 将 Web 用品期限规则同步到既有原型：加入开封后有效天数、按较早日期显示实际到期日、期限筛选与首页待处理计数；原型数据继续标记为演示数据。
- [x] 选择并记录最小前端方案：原生 HTML/CSS/JavaScript，由 Go 二进制嵌入并同源提供，避免引入已有仓库未使用的构建框架；实现登录、资产/用品、冲突时的显式版本选择，以及超管账号、配置和 token 管理界面。说明见 [Web 实施记录](history/v0.1.1-web-implementation.md)。
- [x] 本机临时数据库浏览器验收：资产/用品新增、资产编辑和退役/重新启用/归档恢复、用品实际期限计算和首页待处理数字、用品编辑/归档恢复、空位置保存。
- [x] 390 px 实际浏览器验收：登录/工作区/用品列表无页面横向溢出，用品期限创建、实际到期计算、编辑和归档恢复通过；修复添加用品按钮在窄屏换行。
- [x] 双会话 Web 冲突验收：旧版本提交显示本地与服务器版本；分别验证放弃本地修改并载入远端版本、保留修改并基于新版本重新提交。
- [x] Web 账号状态 UI 验收：停用合成测试账号后新登录被拒绝，恢复后登录成功；修复停用确认文案方向错误。
- [ ] 补完 Web 端到端验收：本机合成 token 的签发单次展示、过期提示与撤销确认闭环已核验，隔离 API 验证撤销后旧 Bearer 凭据被拒绝。390 px 下全部七个路由无页面横向溢出，资产、用品、配置和 Token 新建表单对话框无横向溢出；普通账号隐藏管理入口且直接导航被拒绝。2026-10-04 又在隔离服务中核验已退役资产表单/重新启用、可留空位置的用品表单与已用完状态、配置原文编辑覆盖、Token Query/到期编辑、签发后密钥关闭即不可见，以及名称和空授权校验。OpenDesign 已补上首次载入失败、已有数据刷新失败、重试和提交中状态；Web 客户端也已实现相应错误恢复与表单锁定，Go 全量测试、Proto descriptor、JS 语法检查通过。仍需在实际 Web 客户端浏览器内验收首载失败重试、刷新失败保留内容、慢响应/重复提交及个别表单变体。浏览器安全策略拒绝访问本地临时验收页，未绕过该限制；维护者明确要求暂不处理加载/提交状态的浏览器验收（2026-10-04 已用调试协议在真实浏览器内复验提交锁定不再破坏请求体，见下条；首载失败重试、刷新失败保留内容、慢响应与重复提交仍待验收）。详情见 [Web 实施记录](history/v0.1.1-web-implementation.md)。
- [x] 修复 Web 表单提交锁定破坏请求体的缺陷：锁定控件发生在读取 `FormData` 之前，导致 Token 签发的授权配置恒为空并返回 `400 invalid_api_token`（资产 `retired_date`/`archived_at`、用品 `archived_at` 同样丢失）。现改为锁定前快照 `FormData` 并复用于请求体与版本冲突对比；2026-10-04 在真实浏览器内对隔离服务复验 Token 签发/编辑、已归档且已退役资产、已归档用品和冲突保留本地修改均成功，签发密钥可读取授权配置。证据见 [Web 实施记录](history/v0.1.1-web-implementation.md)。
- [x] 更新既有 OpenDesign 配置管理页并实现到 Go 嵌入式 Web：每个有效配置显示不含 host 的 GET path 和复制反馈；服务器注册开关读取/保存现有设置 API，关闭态说明 App 新注册被拒绝但已有账号仍可登录；未撤销 token 可在一个表单同时修改名称与授权配置，至少保留一个配置，且不显示密钥或修改传递方式/有效期。设计稿实际预览与本机隔离浏览器交互已核验。Android 已将 registration_closed 映射为“服务器已关闭新账号注册，请联系管理员”，单测与 Debug 构建通过；尚未做 Android 实机端到端验收。
- [x] 隔离验收数据库的运维检查：线上部署初始数据库备份及恢复副本 integrity 均为 `ok`；额外临时 API 验收库确认 SQLite 在线备份/恢复保留配置正文和两个 API token 散列，撤销后原 Bearer token 返回 401。没有对正式部署库写入测试配置或 token。
- [x] 一次性本机数据库运维演练：SQLite `.backup` 与恢复副本完整性均为 `ok`，恢复后两条合成账号保留；密码轮换后旧密码 401、新密码 200，恢复轮换前副本后原密码可登录。
- [x] 正式部署数据库在线备份与隔离恢复：服务器备份 `backups/suirenx-v0.1.1-acceptance-20261003-230214.db` 权限 `0600`，源库/备份/恢复副本 `PRAGMA integrity_check` 均为 `ok`，恢复副本逻辑内容摘要与备份一致；验收期间未覆盖运行库，临时恢复副本已清理。
- [x] 已完成生产部署，由 Supervisor 管理 Go 服务并通过 Nginx HTTPS 反向代理；健康接口、嵌入式 Web/CSS/JS 和访问日志 Query 参数脱敏已验收。另修复并部署管理员选中账号刷新后丢失的问题，隔离合成账号/资产验证总览和资产列表刷新后仍指向所选账号；2026-10-03 又部署配置读取 path、注册开关及 Token 编辑更新，并确认服务状态、HTTPS 健康检查和线上资源标记。具体主机信息与验收记录保存在维护者本机忽略文件中；通用部署说明见 [Web 部署指南](web-deployment.md)。
- [x] 完成生产部署安全与回滚验收：v0.1.1 已部署到生产。隔离 Nginx 故障注入已证实默认 error log 会记录 Query token；将其映射为 Bearer 并 rewrite 仍记录原始请求行中的 token。维护者决定生产 Nginx 保持不变，因此在部署指南保留该日志风险提醒，Query token 应优先改用 Bearer；维护者确认没有外部 WAF/APM。正式部署库在线备份与隔离恢复已通过并保留受限备份。隔离与正式生产 Supervisor 的旧版→新版→旧版切换均已通过；正式演练验证了 loopback/HTTPS 健康、旧版与当前版 JS/CSS 哈希、数据库完整性和迁移记录，演练前后数据库逻辑内容摘要一致。初始凭据文件已删除，超管密码轮换按维护者要求暂缓。维护者现已授权发布 v0.1.1；Android 包版本设为 `versionCode=2`、`versionName=0.1.1`，Release workflow 将正常构建并签名 Android APK。
- [x] 运行仓库规定的 Go 全量测试、Proto descriptor 编译、Android Debug 兼容构建和 `git diff --check`；Web JavaScript 语法检查通过。Web 页面由 Go `embed` 提供，没有单独打包构建步骤。
- [x] PR #5 squash 合并，tag `v0.1.1` 与 GitHub Release 已发布。Android signed APK 已通过 v2/v3 验签、zipalign、包名/版本检查和 SHA-256 独立核验，APK、SHA-256 与证书摘要已上传；证据见 [执行记录](history/roadmap-execution.md)。

## 服务端：剩余原稿与安全加固

服务端与内嵌 Web 客户端已随 v0.1.2 发布，并于 2026-10-15 部署：登录/注册在服务层按被请求账号名与连接对端地址限流，超限返回 `429 too_many_attempts`；未知账号登录与错误密码一样执行一次 bcrypt 比较；配置正文上限收敛为 10 MiB（`domain.MaxConfigContentBytes`），HTTP 请求体上限由六倍正文上限加 2 MiB 推导，当前为 62 MiB，以支持最坏 JSON 转义；Web 管理页与部署文档明确"停用账号不撤销已签发 JWT"。生产反向代理已同步为 62 MiB；失败登录限流、管理员登录、重启前 JWT、审计权限、配置上限读取和线上 JS/CSS 哈希均已核对，保留现有配置大小设置，未强制改为总上限。

限流已统一为 `internal/ratelimit` 的键控令牌桶（`golang.org/x/time/rate`，键 map 自管）：认证的账号/对端预算与配置内容读取的 token/对端预算共用同一实现，原来的固定窗口与 `ConfigService` 内的滑动窗口实现均已删除。所有额度在比对或查库之前扣减，失败尝试与成功请求等价计费；配置读取因此必须保留"对端地址"维度，否则调用方只要更换猜测的 token 值就能拿到新额度。新增直接依赖 `golang.org/x/time v0.15.0`（`v0.16.0` 要求 Go 1.26，不可用），`go.mod` 的 `go` 指令因此由 `1.25` 规范为 `1.25.0`。

- [x] 新增服务端加密备份工具 `services/api/cmd/suirenx-backup`：用 `VACUUM INTO` 生成包含已提交 WAL 数据的一致性 SQLite 快照，把快照、`--env-file`、`--include` 部署文件打包为 WinZip AES-256（AE-2）zip，内附 SHA-256 manifest 与迁移列表；`verify`/`extract` 先完整校验，输出文件权限 `0600`，拒绝覆盖既有文件/目录；创建时自动回读校验。已用单测覆盖 WAL 快照、错误口令、密文篡改和往返解包，并用系统 libarchive 交叉验证归档可读。用法见 [部署说明](web-deployment.md#加密备份工具suirenx-backup)。2026-12-17 已用生产主机原生 CGO 构建并安装 `suirenx-backup`（未重启服务；合成数据 smoke 通过，尚未创建真实生产备份）。
- [ ] 同步 OpenDesign 原型 `suirenx-asset-redesign.html`：补上账号停用"不撤销已签发 JWT、需轮换 `SUIRENX_JWT_SECRET`"的说明、登录限流提示与配置正文上限 `10485760`。Web 客户端已先实现这些文案，属"先实现后补原型"的偏差，需核对两者一致。
- [ ] 本次扫描发现但未处理的安全加固：默认新建数据库的目录/文件权限仍需收紧（当前生产目录/文件已确认为 0700/0600）；同步输入仍缺少字段长度上限与主键格式校验。

## Web 审计日志：剩余原稿与浏览器补验

数据表 `admin_audit_log` 早已由管理操作写入（账号启停、超管密码轮换、配置文件增删改、API token 签发/更新/撤销、注册开关与配置上限调整，以及超管修改其它账号的资产/用品），此前没有任何查看入口。现已新增只读端点 `GET /api/v1/admin/audit-log`（仅超管，未认证 `401`、普通账号 `403 superadmin_required`）与 Web「审计日志」页：按时间倒序展示时间、操作者（用户名，缺失时回退 ID）、动作中文标签、对象类型/ID 与原始动作，支持前端关键词过滤。响应返回 `retention_limit`，页面据此说明服务端仅保留最近 [domain.AdminAuditRetentionLimit](../services/api/internal/domain/asset.go) 条。保留上限由该常量统一供三处裁剪 SQL、服务读取与页面文案使用，不再是散落的 `100` 字面量。记录仅覆盖超管操作（含超管改动其它账号数据），普通账号自身的 Web 写入不记录；日志不含密码散列、token 密钥或配置正文。证据：`internal/transport/http/m5_acceptance_test.go` 的 `TestAdminAuditLogEndpointIsSuperadminReadOnly`（未认证/普通账号拒绝、恰好两条超管操作、倒序、保留上限、无凭据泄露）、`internal/service/admin_service_test.go`、一次性临时 SQLite 上真实 HTTP 实测（空列表返回 `[]` 而非 `null`，管理员操作后出现条目且用户名为 `operator`）；`go test ./...` 全量通过。

- [ ] 真实浏览器内验收审计日志页：本机环境无法启动无头 Chrome（DSH 文件沙箱拒绝 crashpad 写入 `~/Library`，GPU 进程 `exit_code=6`），因此 390 px 无横向溢出、导航显示、首载/刷新失败与空态文案均未做浏览器内证据，与上一节既有浏览器验收欠账同类。表格沿用其它页的 `.table-wrap` 横向滚动容器，风险低但仍需实测。
- [ ] 同步 OpenDesign 原型 `suirenx-asset-redesign.html`：本次会话无 OpenDesign 连接入口，未先更新原型即实现 Web 页，属"先实现后补原型"的偏差（同上一节第 2 条），需补审计日志页并核对文案一致。

## 已延期：阶段 A Android 可靠性验收

- [ ] 补完后台长期多周期、实体设备低内存回收、Doze 和厂商省电策略验收；既有 AVD/受控恢复结果不替代实体设备证据。此项不阻塞 v0.1.1。

## 后续版本：Android 到期提醒

- [ ] 按 [提醒规格](prd/reminders-spec.md) 实现用品到期通知、保修提醒和首页待处理入口；开始实现前更新 OpenDesign 并重新核验连接。

## 后续候选

- [ ] 根据真实反馈评估复制记录、CSV、标签与位置管理等需求；未承诺版本，见 [版本规划](prd/roadmap.md)。

## 工具：DSH 配置同步插件

协议 v2 已落到 SuirenX 服务端，而不是独立服务：

- `services/api/internal/configsync` 实现 `/v2` 协议、`004_config_sync.sql` 持久化、设备 token / 一次性配对码 / 限流与 CAS 提交；服务端只把 space 当作不透明租户。
- 现有 Web 增加 `#configsync` 超管页：空间列表、head 文件下载与删除、设备撤销/删除、配对码、版本历史与空间删除；中英文资源完整。
- `tools/dsh-plugins/config-sync` 已装入 desktop profile；`config_sync` 工具注册、插件页图标/详情、详情页内嵌配置区（服务器地址/空间/配对码/定时同步/立即拉取推送）与 `pairing-code` / `paste-token` 授权 flow 均已实测。CLI 双机 `push` / `pull`、配对和撤销在服务端实测通过。
- 2026-12-13 增加 `plugins.json` 插件清单（0.4.0）：清单随设置同步、按 `hosts` 限定机器；插件页对比本机 `package.json` 列出缺失项，点击确认后才调用 Host 插件管理器安装，构建脚本需再次确认，版本漂移只报告；`config_sync` 新增只读 `plugins` 动作。31 项插件测试与宿主路由桩验证通过。
- 2026-12-14 插件升到 0.7.2：新增左侧栏面板，把本机选择写回 `plugins.json`，关闭 `enabled` 的条目安装后不激活，兼容性拒绝时报告 `engines.dsh` 需求；40 项插件测试通过，`tools/dsh-plugins/index.json` 重钉到 0.7.2（`44433d7`）且 `build-index.mjs --check` 通过。该 pin 仍在 `codex/v0.1.5` 上，合并进 main 时必须用 merge 提交（squash 会改写 SHA，索引随之下载失败）。
- 2026-12-14 修复 0.7.3：同一包名只允许在互不重叠的 `hosts` 范围内重复；「使用这台机器」为本机追加仅属于其他 hosts 的选中插件条目时自动带 `hosts`，不再把共享 `plugins.json` 写成重复条目。44 项插件测试通过；本机 `plugins.json` 已修复并按 GQRLPHRYGR 限定新条目，索引 pin 待合并默认分支后重新生成。
- 2026-12-14 修复 0.7.4：「以本机为准写入清单」同时按本机 `package.json` 的 dependencies 回写适用条目的 `version`/`spec`（本机未安装的包保留原 pin），本机已升级而清单仍是旧版本时不再留下漂移。45 项插件测试通过。
- 2026-12-14 0.7.5：去掉 `hosts` 支持——清单不再按主机名筛选，未知的 `hosts` 字段会被丢弃，同名条目一律视为重复；本机 `plugins.json` 已合并为一条无 `hosts` 的 `@suirenx/dsh-config-sync` link 条目并推送。42 项插件测试通过。
- 2026-12-14 修复 0.7.6：升级 official bundle（如 `@deepseek-ai/dsh-subagent-codex`）时改走与插件页相同的 `removeBundle` → `installBundle` 精确版本流程并在失败时恢复旧版本，不再走仅接受第三方包的 `updateBundle`；44 项插件测试通过，索引 pin 待更新。
- 2026-12-18 修复 0.7.7：config-sync 禁止同步本机 `link:` 依赖：`captureManifest` 省略 link 条目，push / pull 双向拒绝含 link 的 `plugins.json`，插件页显示本机 link 警告并引导用「以本机为准写入清单」移除；46 项插件测试通过。
- 2026-12-21 发布 0.8.0 加密密钥同步：默认关闭，仅同步 DSH 凭据库中的 `refs` 与 `kind: api-key` 记录（OAuth grant、设备会话、`.env` 永不同步）；口令经 scrypt 派生后在本机用 AES-256-GCM 加密，服务器只保存 `.config-sync/keys.json` 密文，普通配置同步按 passthrough 保留该文件；提供插件页解锁/推送/拉取/忘记本机材料、`keys_*` 工具动作、CLI `keys-*` 命令与密钥文件备份、三方合并和冲突处理；55 项插件测试通过，实现提交 `ee772fb` 已推送到 main，插件市场索引重钉到 0.8.0 且 `build-index.mjs --check` 通过。
- 2026-12-23 修复 0.8.1：密钥同步状态接口改为“本地状态先返回、远端状态尽力读取”，解锁材料与服务器密文不匹配时返回 `remoteError` 并在页面提示重新输入当前同步口令，不再永久停在读取状态；重新输入正确口令会按服务器盐重新派生并替换本机失效解锁材料。同步口令移入插件页顶部统一配置区，保存即解锁；配置、密钥（仅当已配置口令/存在解锁材料）和插件清单（安装/升级/启用/停用）由「立即拉取 / 立即推送」及定时同步统一执行，未配置口令时跳过密钥同步。60 项插件测试通过；实现提交 `341ef70` 已提交到 main，`tools/dsh-plugins/index.json` 已重钉到 0.8.1（`341ef70`）；本机 profile 仍安装 0.8.0，需更新插件后生效。

剩余：

- [x] 已按 [部署说明](web-deployment.md) 配置 `CONFIG_SYNC_ADMIN_TOKEN` 并部署到正式主机；迁移 004、`/v2/whoami`、管理能力接口和 `https://suirenx.moyinfire.cn` 外部 HTTPS 验收通过。
- [ ] 更新 OpenDesign 原稿：本轮新增配置同步管理页前没有 OpenDesign 连接，属于先实现后补设计，需要核对原型与实现一致。
- [ ] 在真实 Obsidian vault 与 iTerm2 配置上复验对应 adapter；当前只验证了 DSH/opencode 的端到端路径。
- [ ] 用超管浏览器会话在生产控制台实测一次 head 文件删除；本机没有超管密码，当前只在生产库副本上验证了接口行为。
- [x] 插件清单升级到 0.5.0：版本升级走 `updateBundle`、bundle 启停走 `setBundleEnabled`；清单记录 13 个实验性 bundle 与连接器 bundle 的启停状态，README 补了「Restore a fresh profile」流程。
- [ ] 用一台干净机器按「Restore a fresh profile」实际验收一次（当前只用空依赖模拟了计划，真实默认选择可能不同）。
- [ ] 插件市场收录＝两条路径。自建索引（`tools/dsh-plugins/index.json`）需先推送并合并进默认分支，Discover 才能拉到 `git+https://github.com/moyin1004/SuirenX.git?path=tools%2Fdsh-plugins%2Findex.json`；社区目录 awesome-dsh-plugin 的快照条目都是 npm 源，而本仓库还缺 `dsh-plugin` topic、`@suirenx/dsh-config-sync` 也未发布，需先补 topic、`npm publish --access public`（或在 GitHub Release 附 tarball），再按 `data/plugins/<owner>__<repo>.yml` 单文件规则提 PR。
