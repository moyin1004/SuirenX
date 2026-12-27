# 路线图执行记录

本文保留各日期的实施、测试和阻塞证据，不代表当前待办或当前环境状态。当前范围以 [版本规划](../prd/roadmap.md) 和 [TODO](../TODO.md) 为准。文中旧路径为当时记录。

## 2026-10-21：v0.1.4 实体 Android 与发布门禁

维护者授权实体 Android 验证后提交代码、发布 v0.1.4 并部署服务端。此节先记录发布前实际门禁；正式签名附件与生产切换结果在完成后单独补记，不把开发包当作发行包。

- 实体 Android API 36 从已有 v0.1.3 Debug 保留数据覆盖安装 v0.1.4 开发包（Build 12），未卸载或清除数据。标准字号和 1.3 倍字号分别通过 2 项真实语言测试，覆盖中英文双向切换、跟随系统、页面保持和未提交资产名称/金额保持；实际截图已检查。原系统字号和应用跟随系统偏好已恢复。
- 升级前保存不含凭据的私有数据库快照，升级后 integrity 均为 `ok`，业务表与恢复元数据逐表摘要相同；差异仅 SQLite 系统语言元数据和既有自动同步的 `lastSyncedAt`。账号凭据未读取或导出。受限设备证据保存在维护者忽略目录，不提交个人数据。
- 实体设备自动息屏曾造成仪器测试启动超时；唤醒后通过。另修正测试对系统应用语言重建期间暂时没有 Compose 根节点的等待，保留 15 秒超时和其他异常；应用业务行为未因此改变。
- 发布前 Android 相关 79 项单测、Debug 构建、两份 Proto descriptor、Android 574 项资源检查通过。Swift 在隔离 Go HTTP 服务上跑完整 31 项测试，全部通过、无跳过；真实同步覆盖隔离账号、冲突、删除及卖出价/零元/null。
- 只读审查未发现 Android/iOS 发布阻塞；Web 审查发现未知错误码 `constructor` / `__proto__` / `toString` 会命中字典原型属性，已改为仅查询自身属性并补回归。6 项 Node 测试和根/API Go 全量测试通过；服务端 schema、协议及凭据规则未变。
- 提交说明使用简洁 Conventional Commits；发行说明面向用户，交代语言入口、数据/CNY 不变，以及系统语言可能重启 iOS 应用的边界。正式签名升级继续使用隔离设备，个人 Debug 安装保留原签名渠道。

### v0.1.4 正式发布与配套部署

- [PR #9](https://github.com/moyin1004/SuirenX/pull/9) 已 squash 合并；不可变 tag `v0.1.4` 指向 `690f8bc9537a33d07e8319d11429eab496025f28`。最终实体 Android 覆盖安装同一 tag 干净源码的 `0.1.4 / 13` Debug 包，2 项语言/草稿测试再次通过，业务与恢复表仍保持原值；没有切换个人设备签名或更新实体 iOS/iPad。
- [Release APK 运行](https://github.com/moyin1004/SuirenX/actions/runs/39576627125) 成功生成正式 `0.1.4 / 1000701`。独立校验包名、非 debuggable、源码/tag/构建记录、证书与 v0.1.3 连续性、v2/v3 签名、zipalign 和 Fluent Emoji 许可；APK SHA-256 为 `92c57ec98cf35d79d2fef394172fdf9f3c3bbdd6ee7bded9071a2dc40b3bda74`。
- 在只读 AVD 临时副本中，上一正式 v0.1.3 保存合成资产后以正式 v0.1.4 覆盖升级；UID、首次安装时间和资产名称/金额保留，中英文资源在签名优化产物中正常加载，关于页显示实际版本/构建号并隐藏开发信息。该项为隔离模拟器证据，个人实体 Android 的 Debug 验收另计。
- 已向 [v0.1.4 Release](https://github.com/moyin1004/SuirenX/releases/tag/v0.1.4) 上传签名 APK、SHA-256、签名摘要、构建身份和工具链身份五项附件；重新下载全部附件后再次验签并核对身份与摘要通过。
- 服务端从同一提交归档，包含根版本元数据模块和 `services/api`。目标 Linux 启用 CGO，根/API 全量非缓存测试通过；fresh 隔离 HTTP 验证首页版本、五份静态资源、同步幂等、卖出价/零元/null/旧客户端保值及负数拒绝。
- 正式切换前，旧/新二进制均通过生产库独立副本启动，受限数据库备份可恢复且 integrity 为 `ok`。Supervisor 切换后实际进程文件与构建摘要一致，生产 schema 与全表摘要保持一致，迁移仍为 001/002/003；无生产验收写入，账号凭据与代理配置未改。
- 本机独立外部 HTTPS 复核 `/healthz`、首页、`app.js`、`app.css`、`i18n.js`、`zh-Hans.js`、`en.js` 均为 200，匿名审计为 401；首页版本为 0.1.4，静态资源与 tag 源码一致。未触发回滚，旧二进制和数据库的受限回滚备份保留；schema 未变，若回退只替换旧二进制，保留当前数据库及新写入。
- 受限原始证据、截图和运维路径保存在维护者忽略目录；公开文档不包含个人数据、部署地址或凭据。剩余平台边界仍见 [TODO](../TODO.md)。

## 2026-10-20：v0.1.4 多语言支持

共享产品版本已更新为 `0.1.4`，开发分支为 `codex/v0.1.4`。本轮完成多语言源码与开发构建，未创建正式 tag、签名分发包或生产部署，也未覆盖安装个人实体设备。

### 设计与实现

- 在原有唯一 OpenDesign 项目 `suirenx-asset-ui-redesign` 的 `suirenx-asset-redesign.html` 中先补语言入口并预览（Version 83），再实现三端；辅助字号下的单列卡片、指标堆叠、工具栏重排、完整辅助标签和 iPad 侧栏先更新至 Version 84，Version 85 补窄屏平台预览入口。没有另建平行原稿。
- Android 使用原生 `strings.xml` / `plurals`，通用界面文案集中在 `core:ui`，各功能保留自身资源；Android 13+ 使用 `LocaleManager`，旧系统使用独立本地偏好和配置上下文。语言配置不参与账号、同步或业务备份，旧系统偏好可在升级后移交系统应用语言。
- iOS/iPadOS 使用 419 个语义键的原生 String Catalog，语言由系统 App 设置管理；App 内提供当前语言说明与系统设置入口。系统可能重启应用，入口说明先保存未完成编辑；本轮没有声称跨系统重启保留未保存表单。
- Web 使用中英文独立字典与显式 `t()` 调用，登录、工作区及表单都有语言入口；偏好只保存在当前浏览器。切换时保留表单输入、勾选、筛选、冲突快照、一次性密钥和错误状态，不触发业务请求。
- 三端支持简体中文和英文，默认跟随系统/浏览器，无法匹配时回退简体中文；匹配保留中文脚本区别。业务名称、标签、配置原文、协议值及备份内容不作为翻译键。金额继续使用整数分和 CNY，日期值继续按 date-only 处理。
- Android 错误改为稳定标识，由界面映射资源；Swift 核心层提供结构化错误，Web 按服务端 code 映射。未知错误使用安全本地化提示，不把服务端自由文本、文件路径或内部异常直接显示给用户。审查时补上 Swift HTTP code 的格式/长度校验、未知错误兜底和带小数秒的时间戳解析。
- Android 语言切换保留当前页面和未提交资产草稿；注册确认密码只放在 ViewModel 内存，不写入保存状态。英文大字体资产卡改用单列与说明自然换行，避免通过压缩字体隐藏缺失天数。

### 验证结果

- Android 中英文 574 项资源的键、复数类别与格式参数一致。model/data/ui/assets/expiry/settings 共 79 项 JVM 单测通过；Debug 应用及相关仪器测试包构建通过。
- Android API 36 模拟器的最终应用包通过 2 项真实语言切换测试，覆盖双向切换、跟随系统和未提交资产名称/金额保留；设置模块账号、服务器与备份 10 项原生回归通过。最终资产列表/本地化 11 项原生回归通过，其中 360 dp、1.3 倍字号的英文场景检查单复数、用户名称原文、零元卖出价及实际文字布局，并保存截图人工复核。
- Swift 核心共 31 项测试：30 项通过，既有真实 HTTP 联调测试因未提供隔离服务环境跳过 1 项；最终本地化/网络专项 9 项通过。通用模拟器构建成功，产物同时包含 arm64 与 x86_64。
- iPhone/iPad 分别完成中英文标准字号与 AX3XL 辅助字号的原生 UI 验收；最终辅助字号重跑增加视口范围和完整导航标签断言，实际截图确认侧栏、卡片、语言帮助和按钮无横向裁切。横竖屏证据来自专用模拟器；本轮没有真实 iPad 分屏窗口证据。
- Web 6 项 Node 测试通过，覆盖语言优先级/脚本/回退、浏览器偏好、复数/参数、CNY、日期及未知服务端错误。真实 Chrome 中使用受控 API 响应检查 8 个页面、6 类表单，以及冲突、删除冲突、一次性密钥和错误状态的双向切换；切换期间请求数不增加，390 px 表单无横向溢出。受控浏览器响应不等同真实服务端业务联调。
- 根目录和 `services/api` 的 Go 全量测试通过，包括嵌入语言资源的 HTTP 校验；Proto descriptor、Android 资源检查、JS 语法与 `git diff --check` 通过。本轮没有修改数据库 schema、同步协议或运行中的业务数据库。

### 保留的验收边界

Android 12 及以下的实际语言持久化和系统升级接续仍待设备验证；实体 Android/iPhone/iPad 的保留数据升级、系统设置返回与长期使用仍待补验。开发构建、模拟器截图和浏览器受控响应分别保留各自边界，正式发布/部署继续走现有门禁。剩余事项见 [TODO](../TODO.md)。

2026-09-15。用户已授权按路线图实施。阶段 A 部分完成，B/C UI 与功能待设计工具恢复；D 为根据反馈决定的候选，不自动扩大范围。

## 已完成

- 复现 Go `TestM5ConcurrentEditorsAndDatabaseRestore` 失败：两个编辑者的 deferred 事务升级写锁时出现 `database is locked`，HTTP 返回 500 而非保留冲突版本。
- 数据库基础设施使用 URL 安全编码的 SQLite 文件 DSN，所有连接设置 `_txlock=immediate` 与 `_busy_timeout=5000`；在读版本前保留写锁，保留迁移校验与回滚。高争用时最多等待 5 秒，仍可能超时，不能将此修复理解为无限吞吐。
- 并发测试增加同时起跑与 HTTP 状态检查。Go 全包测试通过，该并发/恢复测试连续 20 次通过。
- 新增生产迁移链 v1/v2→v3 仪器测试，验证购入金额、退役日期、归档、备注/标签与用品数量保留，Room 验证最终结构。
- Debug 数据测试包补齐 INTERNET 与本地 HTTP 配置；账号拒绝二次登录测试补初始化步骤。未放宽 release 网络配置。
- 提醒产品规则落到 `reminders-spec.md`，尚未实现通知。

## 当前验证

- Debug APK 构建通过；历史记录中的资产 27、设置 11、数据 5 项单元测试任务通过；2026-09-23 已按文末命令强制补跑资产 32、设置 11、数据 5 项，共 48 项全部通过。
- `medium_phone` API 36 模拟器直接运行独立测试 APK：25 项全部通过，包括新增 2 项升级测试。
- Gradle connected 任务因离线缓存缺少 UTP 依赖未能运行，改用同一已编译 APK 的 AndroidJUnitRunner，结果 `OK (25 tests)`。
- asset/m5 Proto 描述符校验、`git diff --check` 通过。
- 以上 Android 同步主要使用受控 transport；健康探测测试使用设备内回环 HTTP。Go transport 验收不等于两个真实 Android 客户端联网验收。
- 未连接实体手机，未部署服务端，未改变用户运行数据库；未安装业务 APK到用户设备，未提交 Git。

## 2026-09-23：修复 Gradle 单测执行器环境并补跑

### 问题边界与修复

- 先前 `GradleWorkerMain` 失败发生在测试进程启动阶段：`Could not find or load main class worker.org.gradle.process.internal.worker.GradleWorkerMain`，不是断言失败。
- 直接使用系统 shell 时另有 `Unable to locate a Java Runtime`；设置项目既定 Android Studio JBR 后，受限沙箱首次启动又被 Gradle 本地锁服务的 `java.net.SocketException: Operation not permitted` 拦截。这两次均归类为环境失败，未进入业务测试断言。
- 复现命令统一显式设置 JBR、隔离 Gradle 缓存、停止旧 daemon，并使用已有离线依赖；没有修改业务代码、Gradle 配置或测试语义：

  ```shell
  cd /Users/bytedance/Desktop/moyin/suirenx
  JAVA_HOME='/Applications/Android Studio.app/Contents/jbr/Contents/Home' \
  GRADLE_USER_HOME=/private/tmp/suirenx-gradle \
  PATH='/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin':$PATH \
  ./gradlew --stop

  JAVA_HOME='/Applications/Android Studio.app/Contents/jbr/Contents/Home' \
  GRADLE_USER_HOME=/private/tmp/suirenx-gradle \
  PATH='/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin':$PATH \
  ./gradlew :apps:android:feature:assets:testDebugUnitTest \
    :apps:android:feature:settings:testDebugUnitTest \
    :apps:android:core:data:testDebugUnitTest \
    -Pkotlin.compiler.execution.strategy=in-process --offline --no-daemon --rerun-tasks

  JAVA_HOME='/Applications/Android Studio.app/Contents/jbr/Contents/Home' \
  GRADLE_USER_HOME=/private/tmp/suirenx-gradle \
  PATH='/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin':$PATH \
  ./gradlew :apps:android:app:assembleDebug \
    :apps:android:app:createDebugApkListingFileRedirect \
    -Pkotlin.compiler.execution.strategy=in-process --offline --no-daemon --rerun-tasks
  ```

### 真实结果与验收边界

- 单测命令实际执行成功：资产 32 项、设置 11 项、数据 5 项，共 48 项；`skipped=0`、`failures=0`、`errors=0`，未再出现 `GradleWorkerMain`。
- Debug 构建命令实际执行成功：`BUILD SUCCESSFUL`；`assembleDebug` 与 `createDebugApkListingFileRedirect` 均完成。仅有 AGP/Kotlin 弃用及 native strip warning，没有断言或编译失败。
- 本轮未运行 connected/instrumentation 测试、未新增模拟器证据，也未连接实体设备或部署远程服务。既有 API 36 模拟器记录仍明确只是模拟器验收，不能写成真机、后台长期调度、历史安装库或远程部署验收。

## 阻塞与恢复入口

- OpenDesign MCP 项目列表返回 `Transport closed`。
- 已确认安装和 MCP 注册；`codesign --verify --deep --strict` 对本机 Open Design.app 返回 `invalid signature (code or signature have been modified)`。未启动该签名无效的应用，也未下载/重装。
- 已请用户修复可信安装。遵循 AGENTS.md：设计阻塞时记录差异，依赖设计的 UI 保持待办。不能用手写替代原稿绕过。
- 没有可验证的目标部署入口，也没有两台实体设备，真实双端、后台持续运行和历史安装数据库验收仍未完成。

## 初始后续计划（最新进度见文末）

1. 恢复 OpenDesign 后读取原 `suirenx-asset-redesign.html`，先更新 A：同步/冲突直达设置、读取错误、购入总额统计口径，以及用品真实能力文案。
2. 对齐 Android 并验证导航返回、空/错误状态与统计；保留当前唯一账号和服务器独立规则。
3. 更新设计后实施 B：稳定刷新、表单/日期/离开保护、排序组合筛选和用品搜索。
4. 依据 reminders-spec.md 核对 Android 官方文档，更新设计再实现 C：用品通知、保修提醒与待处理入口。
5. 获得真实环境后补双端/后台/历史库验收和目标实例部署验证。CI 与发布工程门禁继续待做。

本轮涉及数据库与新增测试/规格。工作树中已有账号、地址、同步及文档改动为进入任务时存在的用户工作，继续保留；本轮仅在 AccountFlowTest 的既有修改上补了一行初始化。

## 2026-09-22：主页面切换稳定性与待办清理

- 主容器统一持有资产和用品 ViewModel，避免底部 Tab 切换重建页面状态并短暂显示初始 loading 文案。
- 资产和用品刷新改为保留已成功读取的内容；只有首次读取显示 loading，后台刷新通过独立状态表达，不再把已有文字替换为“读取中…”或“—”。
- 新增资产刷新期间保持旧内容可见的 ViewModel 回归测试；其余验证以本轮构建结果为准。
- `docs/TODO.md` 已收敛为当前未完成事项，重复的历史完成记录移至本文件的阶段记录，不再与 `data-sync.md` 和提醒规格重复维护。

## 2026-09-22：阶段 B 未闭环项收口与设备验收

- 在既有 OpenDesign 原稿和既有 `suirenx-asset-ui-redesign` 项目基础上完成本轮实现，不另起一套 UI。阶段 B 的资产/用品表单、日期选择器、日期关系校验、未保存退出确认、资产排序/标签筛选和用品搜索均已落到 Android 原生页面。
- API 36 `medium_phone` / `emulator-5554` 已安装最新 Debug APK。连续切换总览、资产、工具页面后，已加载空态和业务文案持续存在，没有回落到“正在读取”或占位文本；这对共享 ViewModel 的文字闪烁修复完成了设备级验收。
- 设备语义验收确认：资产表单可打开购买日期选择器，填写临时内容后关闭会显示“放弃未保存修改？”；用品详情可打开包装到期日选择器；临时资产/用品均未保存，列表仍为空。
- 先前单测执行被临时 Gradle 缓存缺少 `gradle-worker.jar` 阻塞；补齐同版本缓存后，`:apps:android:feature:assets:testDebugUnitTest` 执行通过，用品模块无单测源码因而为 `NO-SOURCE`。资产/用品 Kotlin 编译、`assembleDebug` 和 `git diff --check` 均通过。
- Local Codex 预览已恢复：在原稿 Studio 中实际打开设置页、资产列表、资产表单和购买日期选择器；预览截图与语义树均确认页面正常渲染、文字保持水平、日期入口可操作、未保存修改确认可达。仍未执行 PDF/图片导出，但这不影响 HTML 原型与 Android 设备验收。

## 2026-09-22：阶段 B 表单与检索体验

- 沿用既有 OpenDesign 项目 `SuirenX 资产管理 UI 重设计` 和入口稿 `suirenx-asset-redesign.html`，在原视觉语言上补齐资产/用品分组表单、日期入口、日期关系校验、未保存修改确认，以及首次读取、刷新中、读取失败、空结果状态。
- Android 资产表单增加日期选择器；购买日期禁止未来日期，保修截止日不能早于购买日期。用品表单增加包装到期日/开封日选择器，保留开封日与有效天数成对规则，并拒绝开封日晚于包装到期日。
- Android 资产列表增加购买日期、金额、日均成本、持有天数排序和升降序切换；状态筛选与多标签筛选可组合，仍在本机列表上完成，不触发重复读取。
- Android 用品列表增加名称、分类、位置搜索和清除入口；搜索、排序、筛选期间保留本机数据口径，不引入库存、补货预测或估值含义。
- 资产和用品表单离开时，系统返回、关闭和取消都会在有修改时进入“继续编辑 / 放弃修改”确认；保存成功直接返回。
- 验证：`assembleDebug`、资产/用品 Kotlin 编译通过；新增资产日期校验与排序/标签组合测试已编译。Gradle 单测执行仍被环境缺失 `worker.org.gradle.process.internal.worker.GradleWorkerMain` 阻塞，不是断言失败；实体设备验收尚未在本轮重跑。

## 2026-09-16：OpenDesign 启动链修复

- 已将 `/Applications/Open Design.app` 从 0.21.1 替换为本机官方更新目录中签名校验通过的 0.22.2，并执行新版 `--headless --mcp-install codex` 重新注册。
- 修复前后台报 `SidecarFactory.create() requires a supervised sidecar context` 并退出，Codex MCP 30 秒启动超时。新版注册使用受监督服务端点；修复后直接 stdio 握手、22 项工具发现、原项目和文件列表读取均成功，启动后签名复查通过。
- 旧应用、Codex 配置和项目数据备份在 `/Users/bytedance/Library/Application Support/OpenDesign-repair-20260916`。三个原设计文件与备份 SHA-256 一致。
- 插件/技能仍为官方当前 0.5.3，无需升级。当前任务没有热加载恢复后的工具，下一任务加载 MCP 后继续阶段 A 设计更新。
- 阶段 A 已补资产/用品创建及更新时间戳预览校验，避免损坏时间戳直到恢复阶段才报错。Debug 和测试 APK 编译通过。
- 2026-09-16 在 API 36 模拟器 emulator-5554 安装独立数据测试包并直接运行 AndroidJUnitRunner：`OK (28 tests)`。新增三项验证：响应丢失后恢复再重试仍复用旧批次且不覆盖恢复版本；恢复中途插入失败同时回滚资产、用品及同步日志并留下有效安全备份，重试成功保留用品归档与空位置；无效时间戳在预览与恢复时均被拒绝且数据不变。
- 此轮没有安装业务 APK；同步仍采用受控 transport，真实双设备 HTTP、后台调度、真实历史安装库及目标服务器部署验收仍待完成。

## 2026-09-17：阶段 A 页面实现与导航验收

### 原稿与实现

- 使用既有 Local Codex 工作流更新原项目 `suirenx-asset-ui-redesign` 的 `suirenx-asset-redesign.html`。运行 `f3b6b131-d3cf-4b84-bea4-608cf48faa3c` 终态 succeeded，实际产出 1 个 HTML；已读取产物，并在浏览器验证冲突入口、返回总览和独立本机读取错误页面。
- 原生总览根据真实同步状态显示待发送、网络等待、认证失败、同步失败或冲突入口；资产与用品冲突合计后直达冲突页，其余直达同步页。设置支持上下文入口和返回原总览，保留主导航状态。
- 资产读取失败始终显示“无法读取本机数据，请重试”，不会因存在同步冲突而被隐藏；重试只读取本机。新增回归测试覆盖失败与冲突并存、读取恢复后冲突保留及没有触发上传。
- 总览/资产页改为“购入总额”“未归档资产购入总额”“服役中日均成本”；未改变金额算法。用品页明确记录期限、在应用内查看临期与过期项目，数据来源显示“本机数据”。

### 验证证据

- Debug APK 构建通过；资产模块 28 项、设置模块 11 项单元测试全部通过。最后一次构建日志：`/private/tmp/suirenx-phase-a-build.log`。
- 在 API 36 `medium_phone` 模拟器覆盖安装 Debug APK，保留已有数据。用合成资产 `PhaseA-Nav-Test12.34`、金额 12.34 元验证：资产页和总览统计正确；首页出现 1 项待发送；点击进入“同步未开启”；顶部“总览”和 Android 系统返回均回到总览且金额/待发送状态保留。
- 设备语义读取确认用品页显示“本机数据”和应用内期限说明。验收记录随后通过应用正常删除，资产列表恢复 0 项；按同步协议保留删除 tombstone，未登录、未开启同步、未上传测试数据。此轮没有实体设备验收。
- 原生冲突入口代码已完成，但设备没有冲突状态，因此未声称完成原生冲突页往返、长列表滚动恢复或真实冲突解决验收。浏览器原型交互与 ViewModel 测试不能替代这些设备验收。

### 尚未完成与恢复位置

- 原稿仍需补“包含未归档的已退役资产”的明确统计说明；提示中的冲突示例数量与列表不一致，归档示例也未驱动列表/统计更新。待原稿修正后再同步依赖的 Android 说明，不将生成成功视为全部设计验收通过。
- 本轮原稿生成后 OpenDesign MCP 工具不可用；直接 MCP 启动诊断报缺少 `@open-design/sidecar`，严格代码签名检查再次失败。此前 09-16 的修复成功记录仅代表当时状态，当前需恢复可信安装及 MCP 后继续原稿修正。
- 真实双设备 HTTP、后台调度、真实历史安装库、目标实例用品空位置修复部署仍未验证。阶段 A 保持部分完成，尚未进入 B/C 实现。
- 所有既有账号、服务器、数据与 Go 修改保留；本轮未提交 Git。

## 2026-09-18：OpenDesign 再次修复与冷启动验收

- 诊断区分两项问题：`/Applications` 副本中 18 个依赖包被 pnpm 移至 `.ignored`，462 个缺失文件哈希全部匹配签名清单；自动更新副本内另有 18 个新增 Next.js 磁盘缓存文件。pnpm 11 的执行前自动安装行为已在临时目录复现。没有历史父进程审计，未声称确定当时的具体触发调用。
- 使用官方 0.22.2 缓存安装包恢复，SHA-256 与官方在线校验和一致，Apple 公证与完整签名通过。损坏更新副本移出活动版本目录，正式启动入口统一为 `/Applications/Open Design.app`，旧备份应用取消 LaunchServices 注册。
- 保留原签名代码：通过应用已有环境配置，将网页运行目录复制至 `~/Library/Application Support/Open Design/local-repair/web-0.22.2`；用户 LaunchAgent 在登录时设置两个 OpenDesign 专用变量。MCP 单独配置 `pnpm_config_verify_deps_before_run=false`，启动参数传递相同防护及外置网页目录，其他 Codex/MCP 配置保持原样。
- 验收：原项目预览正常；停止后台后由 MCP 冷启动成功；握手、22 个工具、原项目和文件读取通过；本任务直接调用 OpenDesign `list_files` 成功；预览与冷启动后严格签名仍通过，5 个原项目文件哈希未变。
- 此修复是针对 0.22.2 的本机绕行配置，不是厂商源码修复；将来升级需复查外置网页版本与应用版本一致，并重新验证签名与 MCP，不能直接假定新版本仍适用。
- 2026-09-18 已在主原稿 `suirenx-asset-redesign.html` 实际补齐统计口径、冲突数量和归档恢复交互；通过浏览器直接加载验证无脚本错误，归档筛选 → 详情 → 恢复会更新列表与统计，冲突状态统计为 3 项并与冲突列表一致。本轮未改 Android 或业务数据边界。诊断与验收记录保存在 `~/Library/Application Support/Open Design/local-repair/repair-verification.json`。

## 2026-09-18：阶段 A 原生设备收尾验收

- API 36 `medium_phone` / `emulator-5554` 直接运行数据层 AndroidJUnitRunner：`OK (28 tests)`；覆盖冲突保留双方、删除与远程编辑冲突、丢响应重试、恢复回滚与安全备份等受控 transport 场景。
- 最新 `app-debug.apk` 已构建并安装。原生 UI 启动成功；总览显示本机统计与待发送状态；设置 → 同步设置可达，页面显示“资产和用品始终存本机”；系统返回键从同步设置回到设置页。
- 本轮没有人为注入真实冲突状态，因此不把原生冲突直达、冲突解决往返和长列表滚动位置恢复写成已验收；真实双设备 HTTP、后台调度、历史安装数据库和目标实例部署仍待真实环境。

## 2026-09-21：真实双模拟器 HTTP 双端同步验收（部分完成）

### 环境与证据边界

- 使用本地 Go 服务、`10.0.2.2:8888` 模拟器地址、合成账号和合成数据；服务使用 `/private/tmp` 隔离 SQLite 数据库。两端是同一 `medium_phone` AVD 的两个只读实例：`emulator-5554` 与 `emulator-5556`，不是实体设备。
- Debug APK 已安装到两端并清空为新安装数据后验收。服务健康检查、账号注册/登录、首次同步和后续手动同步均通过；本记录不代表远程部署、用户运行数据库或历史安装库升级。

### 已实际覆盖

- A 端新增 `dual-asset-A`，B 端真实拉取；B 端编辑为 `dual-asset-B-edited` 后 A 端拉取；A 端删除后 B 端拉取，Room 版本、同步游标、批次和跨端列表均确认删除 tombstone 生效。
- 以共同版本的合成资产制造三次同记录并发编辑。先提交的一端形成服务端新版本，另一端收到真实冲突并进入原生冲突页：
  - 第一次选择“保留本机”，B 端本机版本被发送为新版本，A 端随后拉取；
  - 第二次选择“保留另一端”，冲突页确认后两端收敛到远端版本；
  - 第三次选择“两份都保留”，原生确认文案为创建修改版副本；B 端 Room 中出现 `conflict-B3（副本）` 与原记录，原记录和副本的版本/dirty 状态符合后续发送。
- B 端创建用品 `expiry-empty-location`，不填写可选存放位置；详情页没有位置占位文本，数据库 `location` 为空。B 端提交后 A 端真实拉取，A 端原生详情仍为空，确认没有伪造位置值。
- A 端在断网状态提交用品编辑，原生同步页进入“重试同步”；断网期间数据库保留 `dirty=1` 和冻结批次（实测批次长度 493）。强制停止并冷启动后，待发送入口仍存在；恢复网络并点击同步后批次清空、记录变为 `dirty=0`，用品名称更新为 `expiry-offline-retry`，空位置保持不变。
- A 端通过 Android 系统文件保存器导出本机 JSON 到 Downloads；将导出文件转入 B 端 Downloads 后，B 端通过系统文件选择器打开并进入原生“恢复预览”。预览显示 2 项资产、1 项用品，提示文件校验通过、确认后替换本机数据且恢复前自动备份。
- B 端确认恢复后原生页面显示“已恢复 2 件资产、1 件用品”；B 端原有合成资产 `restore_sentinel_B` 从列表移除，`conflict-B3（副本）`、`conflict-A3` 与 `expiry-offline-retry` 恢复。强制停止并冷启动后数据仍在；`app_backups/pre-restore-*` 已生成，内容包含恢复前的 sentinel 且不含 token/password/auth 字段。

### 仍未覆盖

- 后台长期调度、进程被系统回收后的调度恢复和省电策略未作持续运行验收；本轮的冷启动证据是显式重试冻结批次，不是后台调度验收。
- 未连接实体设备；未使用已安装历史数据库验证升级；未在远程或目标实例部署服务；未覆盖损坏文件或恢复事务失败时的原生 UI 链路。
- 因本轮没有发现可复现的实现缺陷，没有修改业务代码，也没有新增回归测试。Go 全包、Proto 描述符和 `git diff --check` 通过；验收前构建的 Debug APK 已安装到两端并完成上述真实链路。Android Gradle 单测重跑在测试进程启动阶段被环境错误阻塞：找不到 `worker.org.gradle.process.internal.worker.GradleWorkerMain`，不是断言失败，待修复测试执行器/缓存后补跑。阶段 A 总项保持部分完成。

## 2026-09-23：阶段 B 第一批搜索入口校正与表单回归

- 既有 OpenDesign 主原稿 `suirenx-asset-redesign.html` 已在 Local Codex 中继续修改：资产列表默认只显示右上角搜索按钮；资产排序改为标题行内轻量下拉，不再占独立整行或使用厚边框；用品列表同样默认隐藏搜索输入，点击后才展开紧凑搜索行。Studio 预览实际点验了资产/用品默认态、搜索展开/收起和资产排序菜单。
- Android 原生同步该交互：资产列表复用现有 `LazyListState`，搜索/排序/刷新仍在本地状态和 Room 读取边界内；用品列表改为按需展开搜索并保留原刷新入口。未改变 Room 数据模型、同步边界或远端 API。
- 资产原有日期选择、手输日期关系校验、未保存离开保护、保存失败保留输入与刷新旧内容保持不变；用品补齐严格日期手输校验的纯函数和最小回归测试，覆盖无效格式、开封日关系与成对字段规则。
- 验证：`:apps:android:feature:assets:testDebugUnitTest` 与 `:apps:android:feature:expiry:testDebugUnitTest` 通过；`:apps:android:app:assembleDebug` 通过；`git diff --check` 通过。Debug APK 已安装到 `medium_phone` 并启动，Activity 前台运行且无崩溃日志，但本次模拟器无障碍树仍返回启动器节点，因此不把原生搜索/排序点按写成设备级完成。

## 2026-09-23：工具页与设置页切换闪烁修复

- 根因定位为内外层 `NavHost` 虽已禁用进出场动画，但仍使用 Navigation 2.10 的默认 `sizeTransform`；工具页“把日常工具放在一起”和设置页标题在 Tab 切换时会经历一次尺寸变换，表现为文字闪烁。
- 在 `MainActivity` 的外层与 Tab 内层 `NavHost` 统一设置 `sizeTransform = { null }`，不改变 Room、同步边界、Tab 状态保存或页面数据逻辑。
- 验证：修复后 `:apps:android:app:assembleDebug` 通过；Debug APK 已重新安装并启动到 `medium_phone`。模拟器无障碍树当前仍无法读取 Compose 页面节点，因此连续切换后的视觉验收保留在 TODO，未过度宣称设备级完成。

- 2026-09-24 追加检查：API 36 `medium_phone` AVD 实际切换并查看工具页、设置页截图，两页均有完整可见内容；屏幕录制无法在本机工具链可靠抽帧，不能据此确认切换瞬间无闪烁。实体设备验收仍开放。

## 2026-09-23：资产排序控件对齐 OpenDesign

- 依据现有主稿实际预览，将 Android 资产列表排序区从裸文字/分离箭头调整为浅灰圆角胶囊：当前排序字段、下拉箭头与升降序切换合并为一个操作组；列表行移除重复刷新按钮，页面顶部刷新入口保持不变。
- 未改变 `AssetSort`、升降序逻辑、筛选组合、Room 数据来源或同步边界。
- 验证：资产 feature 单测通过，`:apps:android:app:assembleDebug` 通过，`git diff --check` 通过。

## 2026-09-24：工程待办与构建迁移

- README 补充注册与增量同步示例，并澄清 JWT 注销为本地会话结束确认，不会即时撤销无状态令牌。新增发布准备清单，记录版本、签名、隐私信息和分发流程的维护者确认边界。
- 新增 GitHub Actions：Go 全包测试与 `go vet`、资产和 M5 Proto 描述符校验、Android data/assets/expiry 单测、app lint 与 Debug APK 构建。远端 runner 尚未实际执行，需观察首次 CI 运行。
- Android 完成 AGP 9 内置 Kotlin 与 KSP 迁移：移除 `org.jetbrains.kotlin.android`、kapt 及 Gradle 兼容开关；Hilt/Room 处理器使用 KSP 2.3.12。同步更新 AGENTS.md 构建约束。
- Go API 增加校验过的 `X-Request-ID`、错误响应 `error/code/request_id` 字段、JSON 结构化请求日志及读/写/空闲超时。Android 网络请求附带新请求 ID，常规请求与健康探测超时集中定义；业务路由、认证规则与持久化语义未变。
- 新增用品编辑器和同步 DTO 映射测试、HTTP 错误响应/请求 ID 测试。
- 验证：Go 全包测试、`go vet` 通过；`core:data`、资产和用品单测、app `lintDebug`、`assembleDebug` 通过；`git diff --check` 通过。真实远端 CI 尚未执行。

## 2026-09-24：备份/恢复设置页 Compose 仪器验收

- 设置 feature 增加 Compose UI 仪器测试配置与 `BackupRestoreScreenTest`：损坏备份提示在备份页可见且导入入口可重试；恢复失败提示在预览页保持可见，数据替换需再次显式确认；取消预览不会调用确认回调。
- 新增 `DefaultRepositoryScheduleTest`，通过 Room 验证资产及用品写入成功时请求调度、失败写入和只读查询均不触发调度。
- 资产 feature 增加 `AssetsScreenTest`，覆盖搜索默认收起及输入过滤、排序菜单回调、本机读取失败重试。
- 用品 feature 增加 `ExpiryScreenTest`，覆盖搜索默认收起及位置过滤、期限筛选回调、本机读取失败重试。
- 用品 feature 新增 `ExpiryViewModelTest` 3 项 JVM 测试，覆盖加载时保留现有列表、读取失败后重试清除错误、位置搜索仅过滤内存状态且不重新读取仓储。Gradle XML 报告记录 3 tests、0 skipped、0 failures、0 errors。
- 执行 `:apps:android:core:model:test :apps:android:core:data:testDebugUnitTest :apps:android:feature:assets:testDebugUnitTest :apps:android:feature:expiry:testDebugUnitTest :apps:android:feature:settings:testDebugUnitTest`，全部通过；CI Android JVM 测试步骤已同步加入 `core:model` 与 `feature:settings`。
- 在 API 36 `medium_phone` AVD 执行 `:apps:android:feature:settings:connectedDebugAndroidTest`，3 项全部通过（`Finished 3 tests on medium_phone(AVD) - 16`）。
- GitHub Actions Android job 增加 Android 36 Google APIs x86_64 模拟器启动，并执行数据层、资产、用品与设置 feature 的 connected 仪器测试。
- 在 API 36 `medium_phone` AVD 执行 `:apps:android:core:data:connectedDebugAndroidTest :apps:android:feature:assets:connectedDebugAndroidTest :apps:android:feature:expiry:connectedDebugAndroidTest :apps:android:feature:settings:connectedDebugAndroidTest`：数据层 29 项及三个 feature 各 3 项全部通过，共 38 项。
- 设置测试对真实 Compose 页面组件直接提供状态与回调，不经过设置路由的系统文件选择器，也未注入 Room 恢复事务错误；损坏文件至原生提示和恢复失败整条 UI 链路仍保留在阶段 A 待办。
- 资产和用品列表测试都是组件级状态验证；实体设备操作、真实刷新后的滚动保持仍保留在阶段 B 待办。

## 2026-09-24：损坏备份与 Room 恢复失败原生链路验收

- 使用最新 Debug APK 在 API 36 `medium_phone` AVD 通过 Android DocumentsUI 选择共享存储中的损坏 JSON 文件，确认应用接收文件后仍留在备份页并显示错误；原先页面暴露 kotlinx.serialization 解析细节，现已统一为“备份文件格式无效或内容损坏”。
- 在该 AVD 的 Room 数据库副本注入临时 SQLite 触发器拒绝恢复插入，通过 DocumentsUI 选择一份包含 1 项合成资产的有效备份，完成校验预览、显式替换确认，再观察到恢复失败时预览保留、页面显示“恢复失败，原数据未改变”。
- 从停止运行的调试应用中读取数据库，确认失败后 `assets`、`expiry_items` 和 `local_sync_records` 均保持 0 行；随后移除临时触发器并还原验收前数据库副本。既有 Room 集成测试也覆盖事务回滚和恢复前安全备份。
- `LocalBackupRepositoryImpl` 为序列化损坏输入映射稳定错误文案；`BackendViewModel` 对 Room/基础设施恢复失败统一显示“恢复失败，原数据未改变”，新增格式错误 Android 集成测试与 ViewModel 错误状态单测。
- 验证：data AndroidJUnitRunner 30 项、settings Compose 仪器测试 3 项、settings ViewModel JVM 测试和 Debug APK 构建全部通过。当前 CI 仪器测试总数由 38 项增至 39 项。此记录基于 AVD，不代表实体设备验收。

## 2026-09-24：WorkManager 调度注册回归

- 为 `SyncScheduler` 增加仅供测试使用的唯一任务名后缀和计量网络约束；测试在隔离 WorkManager 名称空间中检查任务注册，不会取消或替换正式周期恢复任务，也不会在非计量 AVD 网络上启动 Hilt Worker。
- 新增 2 项 API 36 AndroidJUnitRunner 测试：重新创建 `SyncScheduler` 后从 SharedPreferences 恢复周期并保持唯一周期任务；应用初始化后连续本机写入合并为唯一按修改任务，切换到每日周期后原任务 ID 保持不变，确保没有替换出新任务。
- 执行 `:apps:android:core:data:connectedDebugAndroidTest`，32 项通过。CI 仪器测试配置总数增至 41 项。
- 复核逐项 logcat 后发现周期任务可在注册后立即执行；测试 APK 使用普通 `Application`，会导致 Hilt Worker 初始化异常。增加仅测试计量网络约束后重跑 32 项通过，逐项日志不再出现 Worker 启动或该异常；生产网络约束与 Worker 注入行为未改变。
- 这是调度持久化注册与策略回归证据，不模拟系统杀进程、不等待后台触发，也不覆盖 Doze/厂商省电策略；阶段 A 对真实进程回收和长期调度的验收仍开放。

## 2026-09-24：平台与存储候选项技术评估

- 对照产品规划、`api/proto`、服务端 SQLite 初始化、Room 本地优先约束，以及 Android/Go 资产计算实现，完成原生 iOS、Web 管理界面、SQLite→PostgreSQL 与 C++ 计算模块评估。
- 当前均暂缓：尚无多平台/桌面管理需求证据、数据库瓶颈数据或计算热点 profile。Web 还缺少业务 CRUD 合同；数据库演练应等待部署/并发需求触发；C++ 会引入跨平台绑定成本。
- 在 `docs/platform-and-storage-evaluation.md` 记录每项触发条件和首轮验证边界。没有实施平台扩张、生产数据迁移或性能模块抽取。

## 2026-09-24：OpenDesign 本地 MCP 恢复

- `get_active_context` / `list_projects` 返回 `Transport closed`；只读检查发现已安装 0.22.2 应用包签名校验失败。按既有维修授权先备份旧应用、OpenDesign 数据和 Codex MCP 配置。
- 从官方 GitHub 发布资产取得 0.24.0 Apple Silicon DMG，核对长度并通过 `hdiutil verify`；以沙箱外 `codesign --verify --deep --strict` 和 Gatekeeper 验证官方包及安装后的应用均有效，状态为已公证 Developer ID。
- 保留 `/Applications/Open Design.app` 与 MCP 路径，重注册本地 stdio 服务，配置外置 0.24.0 web standalone 根目录与依赖校验保护，避免运行产物写回已签名应用包。既有 OpenDesign 数据目录未更换。
- 直接 stdio JSON-RPC 握手成功，发现 22 个工具；`get_project`、`list_files` 成功读取 `suirenx-asset-ui-redesign` 及既有三个设计文件，服务启动后应用签名仍有效。
- 当前 Codex 任务加载的旧 MCP 快照仍返回 `Transport closed`；设计工作须在新任务加载修复后的连接后继续。阶段 C 原 brief 的平台/流程/完成度仍待维护者选择，未生成或实现提醒 UI。

## 2026-09-24：Release CI 范围与设备/OpenDesign 复核

- 按维护者确认，将 GitHub Actions 改为仅在 GitHub Release 发布时构建 Android release APK，并保存为 unsigned APK artifact；不部署服务端。运行 `:apps:android:app:assembleRelease` 本地构建成功，产物为 `app-release-unsigned.apk`。远端流程需下一次发布 Release 才触发，签名仍待维护者配置。
- 按维护者要求从 TODO 移除用品空位置修复的目标实例部署事项。
- 重新启动 OpenDesign 0.24.0 桌面应用；重注册时恢复外置 web standalone 根目录和依赖校验保护。签名/Gatekeeper 仍通过；本机 stdio MCP 握手成功并发现 22 个工具。当前 Codex 任务宿主连接仍返回 `Transport closed`，Reminder 原 brief 选择尚未提供，未生成设计或提醒 UI。
- Android 16/API 36 实体设备原安装版本为 0.1.0；新 APK 的 `versionCode`/`versionName` 仍为 1/0.1.0，因此本次是同版本原地重装，不是版本升级。先将本地 Room 主库、WAL 与远端缓存数据库归档到权限为 700 的临时目录，再以同签名 `adb install -r` 安装，未清除应用数据；冷启动后原有页面数据仍显示，数据库主文件与 WAL 保持存在。安装前后 signer certificate 一致。
- 实体设备上实际操作资产/用品搜索展开与筛选、资产排序菜单并恢复原排序；刷新前后可见节点数和文字/边界哈希相同，支持刷新期间列表内容与位置保持。用品搜索已测试可选位置搜索入口；未保存的资产编辑离开会弹出放弃确认；资产与用品日期选择器均已打开；用品表单明确显示位置选填。未保存表单均已退出，没有新增或修改记录。
- 工具页与设置页连续交替切换并在每次切换后采集截图；采样画面均显示完整标题和内容，未见闪烁。此证据是抽样截图观察，不是逐帧录屏分析。
- 在原设备数据副本上只读取 SQLite schema 元数据：本地库 `user_version=3`、远端缓存 `user_version=5`，与当前版本相同。此次同签名原地重装验证了原数据保留，没有实际执行版本升级或 Room schema migration；从历史 schema 升级仍待旧库副本验收。
- 保存失败后保留表单输入没有在实体设备上注入故障验收；应在测试仓储或隔离数据库中验证，不对个人本机数据制造失败。后台长期调度、系统回收恢复和 Doze/厂商省电策略也仍待验收。
- 本机 `gh auth status` 当前显示 `moyin1004` 的 GitHub token 无效；重新认证命令为 `gh auth login -h github.com`。该 CLI 登录仅供本机 `gh` 操作，GitHub Actions 的 Release workflow 不依赖开发机登录态。

## 2026-09-24：Room 历史 schema 与保存失败保留验收

- 复跑资产表单 `AssetFormViewModelTest.failedSaveKeepsInputAndCanRetry`：失败仓储返回错误后，姓名、金额、图标仍在 UI state，未发送成功关闭事件；关闭故障后重试成功。Gradle 结果 `BUILD SUCCESSFUL`。
- 在 `LocalDatabaseUpgradeTest` 之外新增 `RemoteDatabaseUpgradeTest`，分别由 v1、v2、v3、v4 经正式 `RemoteDatabaseModule` migration chain 升到 v5；检查资产与 outbox 内容、sync cursor、既有冲突/用品行和 v5 新增的 `lastSyncedAt` 字段。fixture 在唯一命名的测试数据库内创建并清理。
- 定向执行本地库 v1/v2 升级测试：API 36 `medium_phone` AVD 2/2、Android 16 实体设备 2/2 通过。执行远端缓存 v1-v4 升级测试：AVD 4/4、实体设备 4/4 通过。测试使用 Room 生产迁移类，不触碰实体设备个人应用数据库。
- 这覆盖代码支持的历史 schema 迁移路径；该检查点记录时，实体设备原装数据库已是 Local v3 / Remote v5，来源可确认的旧版整包验收仍未完成。后续进展见本文件“历史安装包 Room 整包升级”。
- 初次连接检查时默认 sandbox 无法启动 ADB/Gradle 本地 socket；改用受控 elevated runner 后测试执行成功。测试 runner 输出提示未能回收部分 logcat，但 instrumentation 结果均明确为 0 failed、0 skipped。
- 同一受控 AndroidJUnitRunner 执行 `SyncSchedulerTest` 两项：API 36 AVD 与 Android 16 实体设备各 2/2 通过。只证明测试 WorkManager 名称空间内的调度注册、偏好恢复与去重，不证明生产进程实际被系统杀死后 worker 已执行，也不覆盖长期运行或 Doze。

## 2026-09-24：WorkManager 进程停止后任务持久性

- 新增 [SyncSchedulerProcessRecoveryTest.kt](/Users/bytedance/Desktop/moyin/suirenx/apps/android/core/data/src/androidTest/kotlin/io/suirenx/core/data/sync/SyncSchedulerProcessRecoveryTest.kt)，分两阶段运行：排入随机唯一名的 1 小时周期任务并等偏好落盘、记录当前 PID；第一阶段测试进程退出且 PID 不再存在；第二阶段启动新 PID，先检查 WorkManager 已恢复任务和周期偏好，再初始化 Scheduler 并确认没有重复任务。
- 通过直接 ADB 运行 instrumentation 两阶段，避开 Gradle 每次 connected-test 调用结束后卸载测试包并清理其状态的问题。API 36 AVD 与 Android 16 实体设备各两阶段 1/1 通过；完成后卸载隔离测试包，Scheduler 也已删除唯一测试任务与偏好。
- 该试验证明 WorkManager 持久化记录经测试进程退出后仍可恢复；周期约为一小时，网络约束为仅测试用 METERED，因此没有触发 Hilt `LocalSyncWorker`。测试进程正常退出不等同于系统回收；不证明生产 App 自动恢复执行、长时间周期触发或 Doze/厂商省电行为。

## 2026-09-24：延迟 Worker 退出后执行探针

- 新增 `WorkManagerBackgroundExecutionTest` 两阶段隔离探针：第一阶段安排 15 秒延迟的测试 Worker 并退出 instrumentation 进程；第二阶段只在 PID 改变后检查完成标记及 WorkInfo。常规 connected instrumentation 构建成功，3 项中 1 项跳过跨进程阶段，符合该测试的保护条件。
- 直接在 AVD 和 Android 16 实体设备运行第一阶段后，AVD 在进程退出后写出测试完成标记；实体设备约 30 秒观察期内未写出，JobScheduler 已显示任务登记，设备未处于 Doze。之后卸载测试包清理了测试任务与标记。
- 这是测试 Worker 的受控探针；实体设备未能在观察窗口内执行，且没有触发生产 `LocalSyncWorker`。不得据此关闭后台调度 TODO，也不能推断 Doze/OEM 限制的根因。

## 2026-09-24：历史安装包 Room 整包升级

- 从历史提交 `15d0f31` 导出独立源码并构建旧版 Debug APK；该 APK 包 ID 为 `io.suirenx.app`、Local Room v2。与当前工作树 APK 的签名相同，二者均为 versionCode 1 / versionName 0.1.0；此为源码版本替换和数据库升级验收，不证明正式递增版本号发布。
- 仅在 API 36 `emulator-5554` AVD 安装旧 APK，选择本地模式并通过旧版 UI 创建合成资产 `upgrade_probe_v2`（123.45 元，包含备注）；未对 Android 16 实体设备执行卸载、安装、清数据或改库。
- 覆盖安装当前工作树 APK，保留应用数据并冷启动。总览与资产页显示原资产及金额；停止应用后只读 SQLite 元数据显示 Local `user_version=3`，合成资产 ID、名称、金额和备注均保留，且 `local_sync_records` 与 `local_sync_session` 已由迁移创建。再次冷启动成功。
- 该历史 APK 来自可追溯源码提交且 Room 数据库由实际安装应用创建，满足历史安装数据库整包升级验收；同一 versionCode 的事实作为限制保留，正式发布时仍须使用唯一递增 versionCode。

## 2026-09-24：生产 LocalSyncWorker 进程终止后恢复

- 在 API 36 AVD 保持本地模式，断开 AVD 网络后经当前应用 UI 提交合成资产，WorkManager 中 `suirenx-sync-change` 的 `LocalSyncWorker` 处于 `ENQUEUED`，网络约束为 CONNECTED。
- 记录原进程 PID 后将应用送到后台，并以应用 UID 发送 SIGKILL；PID 消失。应用仍停止且网络隔离时，WorkManager 数据库中的同一项任务保持 `ENQUEUED`。
- 恢复 AVD 原有网络开关后，Android 启动新的应用 PID；logcat 明确记录生产 `io.suirenx.core.data.sync.LocalSyncWorker` 开始运行并返回 `SUCCESS`。本地存储模式下该 Worker 不调用远端同步，不读取或发送个人数据。
- 该项证实 AVD 上生产 Worker 的单次本地模式任务可在进程被强制结束后恢复；SIGKILL 不是系统内存回收，且未覆盖远端服务、周期触发、Doze 或实体设备厂商限制，因此阶段 A 保持开放。

## 2026-09-28：数据层 Android instrumentation 复核

- 在 API 36 `medium_phone` AVD 重跑 `:apps:android:core:data:connectedDebugAndroidTest`，Gradle `BUILD SUCCESSFUL`；XML 汇总为 40 tests、0 failures、0 errors、2 skipped。
- 两个 skipped 项分别是 `SyncSchedulerProcessRecoveryTest` 和 `WorkManagerBackgroundExecutionTest` 的第二阶段，需第一阶段退出后由新进程启动；一次 connected-test invocation 按测试保护条件跳过它们。调度/迁移等单进程仪器覆盖通过，但本次不新增进程重启证据，也不覆盖系统回收、周期实际触发、Doze 或实体设备厂商策略。

## 2026-09-28：AVD 强制 Doze 下的 WorkManager 延迟探针

- 在 API 36 `medium_phone` AVD 分两阶段直接运行现有 `WorkManagerBackgroundExecutionTest`。第一阶段安排 15 秒测试 Worker 并退出；随后进入 deep Doze，20 秒后确认系统仍处于 `IDLE` 且测试 SharedPreferences 没有完成标记。
- 调用 `dumpsys deviceidle unforce` 解除强制 Doze后，等待 20 秒并运行第二阶段；测试通过，断言完成标记与 WorkInfo `SUCCEEDED`。此结果只验证 AVD 上的隔离测试 Worker 在强制 Doze 下延后、退出后恢复，不验证生产 `LocalSyncWorker`、周期任务触发、LMK 回收或实体设备/OEM 省电策略。

## 2026-09-28：生产周期 Worker 经 ActivityManager 终止后恢复

- 在 API 36 `medium_phone` AVD 启动当前 Debug app，确认 `StorageMode=Local` 和 `SyncSchedule=OnChange`，其生产周期恢复任务由 Android JobScheduler 登记，最小周期为 15 分钟。
- 将 app 退到后台后，Android ActivityManager 于 11:48:18 记录 `Killing 4096:io.suirenx.app ... kill background`；PID 消失，周期 Job 仍保留。11:59:48 系统以新 PID 4556 启动 `SystemJobService`，记录到 `LocalSyncWorker` 开始和 `Worker result SUCCESS`，随后 JobScheduler 注册下一周期。
- 这是 AVD 一次系统 ActivityManager 后台终止后的生产周期恢复证据。因为没有制造系统低内存压力，它不证明 LMK 自动回收；单次周期也不能证明长期稳定性，实体 Doze/OEM 策略仍未覆盖。Local 模式 worker 在调用远端同步前直接返回成功。
- 在同一 AVD 后续保留 `StorageMode=Local` / `SyncSchedule=OnChange`，启动 app 后按 Home 退到后台：生产 `LocalSyncWorker` 于 12:14:48 与 12:30:11 两次返回 `SUCCESS`；第二次约在后台 15 分钟后运行，之后 JobScheduler 再登记下一周期。两次使用 PID 3067。此观察补充生产 worker 在后台周期中的一次重复执行，不覆盖进程被回收、长期稳定性、LMK 或实体设备/OEM 行为。
- 再以 `am kill io.suirenx.app` 结束后台 PID 3067，`ApplicationExitInfo` 记录 `USER REQUESTED / KILL BACKGROUND`；PID 消失而 JobScheduler 作业保留。11 分钟后 ActivityManager 以新 PID 4211 为 `SystemJobService` 启动 app，日志显示生产 `LocalSyncWorker` 于 12:46:07.886 开始并在 12:46:07.904 返回 `SUCCESS`，随后 JobScheduler 保留下一周期。该结果证明一次受控 ActivityManager 后台终止后的真实生产 worker 恢复；手动 `am kill` 仍不是 LMK，亦不证明长期稳定性或实体设备/OEM 策略。

## 2026-09-28：低 RAM AVD 下 lmkd 回收与生产 Worker 恢复

- 在不改动 `~/.android/avd/medium_phone.avd/config.ini`（保存配置 `hw.ramSize=2048`）的情况下，以 `-memory 1536 -lowram -no-snapshot` 启动 Android 16/API 36 AVD。现有 SuirenX 安装、Room 数据、`StorageMode=Local` 与 `SyncSchedule=OnChange` 均保留。
- 临时内存探针用不可压缩页施加 guest 内存压力。`dumpsys activity lmk` 显示共 74 次 LMK；lmkd 日志明确记录 swap 余量仅 224 KiB、thrashing 108% 时回收 `io.suirenx.app` PID 3167（oom_adj 900）。`ApplicationExitInfo` 对应记录为 `reason=LOW_MEMORY`。随后停止全部临时探针，guest 可用内存恢复；临时源码、JAR 和设备内探针文件已清理。
- 进程退出时 WorkManager 周期作业仍在 JobScheduler。13:01:41 ActivityManager 以新 PID 4786 为 `SystemJobService` 启动 app，生产 `LocalSyncWorker` 开始并于 13:01:41.378 返回 `SUCCESS`，之后登记下一周期。偏好仍为 Local/OnChange；按 `LocalSyncWorker` 的本地模式分支，本次未调用远端同步。
- 当前源码 `:apps:android:app:assembleDebug` 构建成功，Gradle 判定输出 `UP-TO-DATE`。该结果覆盖 API 36 AVD guest 的真实 lmkd 回收及生产任务恢复；不替代实体设备、OEM 策略或长期稳定性验收。
- 继续观察至 13:32:27，距该成功约 31 分钟。JobScheduler 的下一周期已超过最早运行时间约 16 分钟，报告 `Ready=true`、网络约束满足、设备为 `ACTIVE`，但日志没有第二次 Worker 启动。单次结果可能反映系统批处理延迟，也可能需要继续排查，不能宣称周期稳定性通过。
- 查阅 [WorkManager `ExistingPeriodicWorkPolicy`](https://developer.android.com/reference/androidx/work/ExistingPeriodicWorkPolicy) 与 [周期任务定义](https://developer.android.com/develop/background-work/background-tasks/persistent/getting-started/define-work)：周期时长是最小重复间隔，执行时点还会受约束和系统优化影响；同周期的 `UPDATE` 保留原入队时间。由此不能仅凭 JobScheduler `Ready=true` 或一次超过最早时点的等待认定 app 有调度缺陷，当前证据不支持直接改策略。
- 本轮没有连接的 AVD/实体设备。通过 Android SDK Emulator 37.1.11 启动 `medium_phone` 时进程退出，报告 Qt 构建需要 NEON；周期后续实测待兼容的 Emulator runtime 或实体设备可用。

## 2026-09-28：Release 签名 workflow 接线

- Release workflow 增加四项 GitHub Actions secrets 的条件签名路径。四项均缺省时继续产出 unsigned APK；只配置部分值时失败；全部配置时写入临时 keystore、生成签名 APK、运行 `apksigner verify` 并上传 SHA-256 和证书摘要。
- 未读取、生成或提交任何签名密钥。真实维护者 secrets、签名 APK 的安装升级验收、运营主体/隐私政策和分发账号仍待维护者配置与确认。
- Release job 使用 GitHub `release` Environment；维护者需在其中配置保护规则与 secrets。复核 `:apps:android:app:assembleRelease` 成功生成 unsigned release APK，`zipalign -c -v 4` 校验成功；YAML 解析和从 workflow 提取的两段 shell `bash -n` 检查通过。GitHub Release 尚未触发，真实签名材料未配置。
- 随后以仅用于本地验证的一次性测试 keystore 执行 workflow 的配置检查和签名脚本：`configured=true`，unsigned APK zipalign 检查通过，签名 APK 成功生成，`apksigner verify` 确认 v2/v3 签名有效，SHA-256 文件生成成功。测试 keystore、签名产物及提取脚本均在 `/private/tmp`，验证后清理；不代表真实维护者密钥、GitHub Actions runner 或签名升级验收。
- 另实际执行签名配置检查脚本的无密钥与部分密钥分支：四项空值写出 `configured=false`，只设置一项会以错误退出并拒绝继续。该检查使用空值和虚构占位字符串，没有读取真实 secrets。

## 2026-09-28：OpenDesign brief 连接复核

- 通过 Codex MCP 注册检查确认 `open-design` 仍启用并指向本机 0.24.0 stdio runtime；Brief 收集调用返回 `Transport closed`，没有创建可确认的 draft/workflow。
- `/Applications/Open Design.app` 的 `codesign --verify --deep --strict` 返回 `invalid signature (code or signature have been modified)`，签名 Authority 显示 unavailable。未执行该签名无效的应用包，也未绕过 OpenDesign 直接改提醒 UI；按 AGENTS.md 保留设计依赖任务待处理。
- 本轮再调用当前设计上下文与项目列表的只读接口，均返回 `Transport closed`；尚未读取或改写提醒原型。

## 2026-09-28：周期 Worker 恢复竞态修复

- 冷启动日志显示，JobScheduler 通过 `RescheduleReceiver` 恢复生产周期 Worker 时，应用 `onCreate()` 又调用 `SyncScheduler.initialize()`。原有 `UPDATE` 替换了相同周期 WorkSpec 的 generation，恢复中的 worker 随即被取消并重启。
- 将 `initialize()` 的唯一周期任务策略改为 `KEEP`；用户明确切换周期时继续使用 `UPDATE`。新增仪器测试 `initializeKeepsExistingPeriodicWorkGeneration`，断言初始化不改变任务 ID 或 generation。
- 在 API 36 `medium_phone` AVD 运行 `:apps:android:core:data:connectedDebugAndroidTest`：Gradle 成功，XML 为 41 tests、0 failures、0 errors、2 skipped；跳过项要求两个独立 instrumentation 阶段。`:apps:android:app:assembleDebug` 成功。
- 重装 APK 保留已有应用数据后冷启动，WorkManager generation 维持 23；生产 `LocalSyncWorker` 于 13:55:02 与 14:10:02 两次自然返回 `SUCCESS`。StorageMode 为 Local，本次不会调用远端同步。
- 随后把 app 退到后台并 `am kill`，`ApplicationExitInfo` 记录 `USER REQUESTED / KILL BACKGROUND`，PID 4668 消失，JobScheduler 周期项仍存在。最早运行时间过后约 4 分钟，作业 `Ready=true` 且约束满足，但系统没有自然启动 worker。用 `cmd jobscheduler run -n androidx.work.systemjobscheduler -s io.suirenx.app 73` 保留当前约束受控触发；ActivityManager 以新 PID 6029 启动生产 `LocalSyncWorker`，于 14:28:52 返回 `SUCCESS`，JobScheduler 随后登记下一周期（job id 74）。
- 对 PID 6029 再次执行后台 `am kill` 后，第二个周期 Job 74 到达最早运行窗口后约 5 分钟仍为 `Ready=true`，未自然启动；通过同样方式受控触发后，系统以新 PID 6737 启动 worker，14:48:56 返回 `SUCCESS`，随后登记 job 75。两次受控运行均证明进程死亡后的 JobScheduler/Worker 初始化链路可以成功，但 AVD 自然周期在到期后数分钟未执行，不能据此通过自然恢复或长期稳定性验收。实体设备/OEM Doze 仍未覆盖。

## 2026-09-28：OpenDesign 本机签名恢复

- 从 [OpenDesign 0.24.1 官方发布页](https://github.com/nexu-io/open-design/releases/tag/open-design-v0.24.1) 获取 Apple Silicon DMG，验证 DMG 完整性；候选应用和安装后应用均通过 `codesign --verify --deep --strict`，`spctl --assess --type execute` 接受为 Developer ID notarized app。
- 更换前备份了原应用、约 1.9 GB 的用户数据目录、Codex MCP 配置和环境启动脚本；旧应用仍保留在备份目录。注册 0.24.1 随附 web standalone runtime，恢复应用可以正常启动。
- Codex 当前任务里的 `get_active_context` 和 `list_projects` 仍返回 `Transport closed`；手工启动 stdio 探针在等待握手时超时。不能据此宣称 MCP 握手、工具发现或 SuirenX 既有项目读取成功，故未重提 brief，也未修改提醒原型或实现 UI。待当前任务连接加载修复后的 MCP 后再按既有设计流程继续。

## 2026-09-28：排除 Android 平台备份中的认证凭据

- Android manifest 原先开启 Auto Backup，但未提供排除规则；`AuthTokenStore` 将 bearer token 写入 `sharedpref/auth.xml`，而 Android 默认会备份 SharedPreferences。
- 新增 Android 11 及以下 `fullBackupContent` 规则，以及 Android 12 及以上 `dataExtractionRules`；云备份和设备转移均排除 `auth.xml`，保留 Room 和其他应用数据备份规则。
- `:apps:android:app:assembleDebug` 与 `:apps:android:app:assembleRelease` 均成功。合并 Manifest 指向两套规则；`aapt dump xmltree` 确认 Debug 与 unsigned Release APK 的云备份、设备转移及旧版完整备份均包含 `auth.xml` 排除项（Release 构建会缩短 XML 资源路径）。AVD 的 Backup Manager 为 disabled；为避免触碰已有应用数据，本轮未启用或触发平台备份。真实云备份/换机恢复尚未在实体设备上验证。

## 2026-09-28：GitHub Release Environment 状态核查

- `gh repo view` 显示当前身份为仓库 Admin；只读请求 `GET /repos/moyin1004/SuirenX/environments/release` 返回 404，因此 `release` Environment 尚不存在。
- 没有创建无保护的空环境，也没有读取或写入任何签名 secrets。维护者需提供保护审阅人/部署分支策略，并在正式配置中保存签名材料。


## 2026-09-30：从旧 TODO 归档的验收记录

以下为截至 2026-09-29 的历史证据补充；未完成验收仍见当前 TODO，不能将归档理解为验收完成。

### 阶段 A：可靠性收尾

- 2026-09-24：WorkManager Android 仪器测试在 API 36 AVD 与 Android 16 实体设备各 2 项通过，验证同步周期偏好在 Scheduler 重建后恢复、周期恢复任务保持唯一、按修改任务合并且切换到周期模式后不再新排按修改任务。测试使用唯一任务名和仅测试生效的计量网络约束，避免在测试 APK 中执行 Hilt Worker；未等待周期 worker 执行。
- 2026-09-24：新增两阶段隔离测试；第一阶段退出后确认测试进程已结束，第二阶段 PID 变化且 WorkManager 周期任务记录和周期偏好仍持久化，Scheduler 初始化后任务仍唯一。AVD 与 Android 16 实体设备各 1/1 通过。该试验没有执行生产 App worker。
- 2026-09-24：另用 15 秒延迟的隔离 Worker 探测 instrumentation 进程退出后的后台执行。AVD 观察到完成标记；实体设备约 30 秒后仍未完成，尽管系统已登记调度任务。该 Worker 只写测试标记，不代表生产同步执行；实体设备后台行为尚未确认。
- 2026-09-24：在 API 36 AVD 的本地模式下，断网排入生产 `LocalSyncWorker`，确认 WorkManager 状态为 `ENQUEUED`；通过应用 UID 结束后台进程后，PID 消失且任务仍持久化。恢复网络后出现新 PID，生产 Worker 执行并返回 `SUCCESS`；本地模式未发起服务器请求。
- 2026-09-28：重跑 `:apps:android:core:data:connectedDebugAndroidTest`，API 36 `medium_phone` AVD 的 XML 结果为 40 tests、0 failures、0 errors、2 skipped。跳过项是要求分两阶段重启测试进程的恢复测试；本次单次 Gradle invocation 不构成其进程恢复验收。
- 2026-09-28：在 API 36 AVD 将隔离的 15 秒 Worker 探针分两阶段运行；强制 deep Doze 期间等待 20 秒仍无完成标记，解除 Doze 后新 instrumentation 阶段确认 Worker 完成且 WorkInfo 为 `SUCCEEDED`。这只证明测试 Worker 在 AVD 强制 Doze 下延后并恢复，不代表生产 `LocalSyncWorker`、周期任务、系统内存回收或实体设备厂商策略。
- 2026-09-28：API 36 `medium_phone` AVD 的生产 app 处于 `StorageMode=Local`。Android ActivityManager 于 11:48:18 以 `kill background` 结束 PID 4096；WorkManager 的 JobScheduler 周期作业仍保留。11:59:48 系统以新 PID 4556 启动 `SystemJobService`，生产 `LocalSyncWorker` 返回 `SUCCESS`，随后注册下一周期作业。此为一次 AVD ActivityManager 后台终止后的生产周期恢复证据；本地模式分支未调用远端同步。
- 2026-09-28：同一 API 36 `medium_phone` AVD 保留 Local/OnChange 设置并正常启动 app 后按 Home 退到后台；12:14:48 与 12:30:11 两次生产 `LocalSyncWorker` 均返回 `SUCCESS`，第二次发生在应用后台约 15 分钟后，JobScheduler 随后登记下一周期。两次运行使用同一 app PID 3067；这补充了单次后台周期执行证据，但不证明进程回收、长期稳定性、LMK 或实体设备/OEM 策略。
- 2026-09-28：在相同 Local/OnChange AVD 上再次用 `am kill` 结束后台 PID 3067；`ApplicationExitInfo` 记录 `USER REQUESTED / KILL BACKGROUND`，当时 PID 消失且 JobScheduler 作业仍在。12:46:07 系统以新 PID 4211 启动 `SystemJobService`，生产 `LocalSyncWorker` 返回 `SUCCESS`，随后进程被冻结、下一周期仍登记。此为受控后台终止后的生产任务恢复，不是 LMK 自动回收。
- 2026-09-28：在未修改已保存 AVD 配置（`hw.ramSize=2048`）的前提下，以 `-memory 1536 -lowram -no-snapshot` 启动 API 36 `medium_phone`，保留原 app 数据与 Local/OnChange 设置。向 guest 注入不可压缩内存页后，lmkd 记录 74 次 low-watermark 回收；当 swap 仅剩 224 KiB、thrashing 为 108% 时，lmkd 以 `LOW_MEMORY` 回收 SuirenX PID 3167（oom_adj 900），`ApplicationExitInfo` 原因一致。WorkManager 周期作业在进程退出时仍登记；停止临时探针、内存恢复后，13:01:41 ActivityManager 用新 PID 4786 启动 `SystemJobService`，生产 `LocalSyncWorker` 返回 `SUCCESS` 并登记下一周期。Room 偏好仍为 Local/OnChange，worker 本地模式分支在同步前返回，不会上传数据。当前源码 `:apps:android:app:assembleDebug` 成功（UP-TO-DATE）。这验证 API 36 AVD guest 中真实 lmkd 回收与生产 worker 恢复，不替代实体设备测试。
- 2026-09-28：上述成功后再观察下一周期至 13:32:27（距成功约 31 分钟）；JobScheduler 的作业已超过最早运行时间约 16 分钟，报告 `Ready=true`、网络约束已满足、设备为 `ACTIVE`，但仍未看到第二次 Worker 启动。此单次 AVD 观测记录为周期执行延迟/尚未验证，不能据此区分系统批处理与应用调度问题。
- 2026-09-28：复核 Android 官方 WorkManager 文档：周期间隔是重复运行的最小间隔，实际时点取决于约束和系统优化；`ExistingPeriodicWorkPolicy.UPDATE` 在周期未变时保留原入队时间。JobScheduler 显示 Ready 及单次超时都不能单独证明应用调度缺陷，因此暂不盲目改策略。当前无连接设备；尝试启动 `medium_phone` 时本机 Emulator 37.1.11 退出并报 Qt 构建需要 NEON，后续周期实测需恢复兼容的 Emulator runtime 或连接设备。
- 2026-09-28：定位到冷启动恢复竞态：`Application.onCreate()` 在 JobScheduler 启动生产 Worker 时也会调用 `SyncScheduler.initialize()`；其周期任务使用 `UPDATE` 会替换 WorkSpec generation，造成正在恢复的 Worker 被取消并立即重启。现已将初始化改为 `KEEP`，用户明确选择周期时仍用 `UPDATE`；新增测试断言初始化保持 Work ID 与 generation。API 36 AVD 数据层仪器测试 XML 为 41 tests、0 failures、0 errors、2 skipped（两阶段进程恢复测试需单独运行），Debug APK 构建成功。重装后冷启动 generation 保持不变，13:55 与 14:10 两次生产 `LocalSyncWorker` 自然返回 `SUCCESS`。随后结束后台 PID 4668，JobScheduler 周期项仍保留；到期后约 4 分钟仍未自然启动，`Ready=true` 且约束满足。使用 `cmd jobscheduler run -n androidx.work.systemjobscheduler -s io.suirenx.app 73` 受控触发后，系统以新 PID 6029 启动生产 Worker 并返回 `SUCCESS`。结束 PID 6029 后，下一周期同样在最早时间后约 5 分钟仍未自然启动；受控触发 job 74 后，新 PID 6737 的生产 Worker 于 14:48:56 返回 `SUCCESS` 并登记 job 75。两次均为受控进程恢复，不算自然周期恢复验收；实体设备/OEM Doze 与长期稳定性仍待验收。
- 尚未验证实体设备低内存回收、长期多周期稳定性，以及实体设备 Doze/厂商省电策略。AVD 的 LMK 证据不代表不同设备厂商的后台策略。

### 阶段 C：提醒

- 规格已明确权限、频率、去重、修改后撤销和时区边界；通知功能尚未实现。
- 2026-09-22 产品决策：用品当前只做期限管理，不扩展库存、消耗或补货预测；提醒采用规格中的默认方案（默认关闭，用户主动开启后每日 09:00 本地时间摘要，用品复用现有临期天数）。
- 2026-09-24：已发出 OpenDesign Cloud 原型需求卡，等待平台/流程范围/完成度选择；确认后再更新既有设计稿并实现提醒。
- 2026-09-24：OpenDesign 0.24.0 已重新启动；本机 stdio 握手与 22 项工具发现通过，但当前任务宿主仍返回 `Transport closed`，提醒原型仍须在可用任务连接和既有 brief 选择后更新，未绕过设计确认实现提醒。
- 2026-09-28：依据 Android 官方 AlarmManager、WorkManager 与通知权限文档，规格已确定每日使用非精确本地闹钟触发 Worker；不申请精确闹钟权限，并补充 API 33+ 通知授权与 API 26+ 通知渠道要求。设计稿与通知实现仍待 brief 选择和可用的 OpenDesign 任务连接。
- 2026-09-28：重新尝试收集 brief 仍收到 `Transport closed`。本机已注册 0.24.0 stdio runtime，但 `/Applications/Open Design.app` 的严格签名验证失败（Authority unavailable）；依 AGENTS.md 保留提醒 UI/实现待设计，不运行或改写无效签名的应用包。
- 2026-09-28：本轮对 OpenDesign Cloud 再次调用当前项目和项目列表只读接口，仍返回 `Transport closed`；未能恢复设计上下文或更新既有原型。
- 2026-09-28：已从官方 0.24.1 Apple Silicon 发布包恢复 OpenDesign。本机安装包通过严格代码签名验证和 macOS notarization assessment，应用可启动；已保留原应用、用户数据和配置备份，并注册随附 web runtime。当前任务的 OpenDesign 工具仍返回 `Transport closed`，不能核验握手、工具列表、SuirenX 项目读取或待处理 brief；Codex 需要新任务加载修复后的 MCP 配置，再继续设计流程。
- 2026-09-29：当前任务仍未加载 OpenDesign 工具；本机 `open-design` MCP 注册为启用并指向 0.24.1 runtime，但本轮无法读取项目或收集阶段 C brief。按设计工作流需在新任务加载该连接后先更新既有原型；提醒 UI 与实现继续待办。

### 阶段 D：根据反馈决定

- 2026-09-24：本轮没有新的真实使用反馈，因此暂不把 CSV 导入导出提升为实现承诺；现有本地 JSON 备份/恢复保持现状。

### 工程 backlog

- 已新增 [发布准备清单](../release-readiness.md)，记录版本、签名和隐私待确认项；正式签名、运营者信息、隐私政策发布与分发账号仍需维护者提供并验收。
- 2026-09-28：Release workflow 已增加 `release` Environment secrets 的条件签名、zipalign 检查、`apksigner verify`、SHA-256 与证书摘要 artifact；未配置 secrets 时保留 unsigned artifact，部分配置会失败。Environment 保护规则、真实维护者密钥、签名安装升级、运营者隐私信息和分发验收仍未完成。
- 2026-09-28：发现 Android Auto Backup 默认会包含保存登录 token 的 SharedPreferences `auth.xml`。已添加 Android 11 及以下 `fullBackupContent`、Android 12 及以上 `dataExtractionRules`，两者都排除该文件，同时保留其他应用数据备份。Debug 与 unsigned Release APK 均构建成功；`aapt dump xmltree` 确认两个 APK 的云备份、设备转移和旧版完整备份均含排除规则。实际云备份与换机恢复仍待支持设备验收。
- 2026-09-28：本地 `:apps:android:app:assembleRelease` 成功且 unsigned APK 的 zipalign 校验通过；workflow YAML 与签名 shell 语法检查通过。此构建仍是 unsigned，不代表 GitHub Release runner 或真实签名验收。
- 2026-09-28：使用仅存于 `/private/tmp` 的一次性测试 keystore，实际执行 workflow 的配置检查和签名脚本；配置分支识别、zipalign、签名 APK 生成、v2/v3 验签和 SHA-256 文件生成均通过。临时材料已清理；这只验证脚本路径，不代表真实维护者签名、APK 升级或 GitHub Release 验收。
- 2026-09-28：又实际执行配置检查脚本的无密钥与部分密钥分支；四项空值输出 `configured=false`，仅设置一项时以错误退出并拒绝部分配置。
- 2026-09-28：通过当前 Admin 身份只读查询 GitHub，`viewerPermission=ADMIN`，但 `/environments/release` 返回 404，说明该 Environment 尚未创建。保护审阅人、允许部署的分支和正式签名 secrets 仍需维护者确定与配置。

## 2026-09-30：v0.1.0-preview 发布准备

- 保留并整理当前需求、待办和历史文档；Android versionName 为 `0.1.0-preview`，versionCode 为 1。
- Go `go test ./...`、asset/m5 Proto descriptor 编译、Android Debug 构建、core:model / core:data / feature:settings 单元测试通过；本地 Markdown 链接与 diff 空白检查通过。
- 按维护者授权生成长期 RSA 4096 位 JKS 签名密钥，存放仓库外并以仅当前用户可读文件交付；未将密钥或密码写入仓库。
- 已创建 GitHub `release` Environment，仅允许 `v*` tag，四项签名 secrets 已配置。维护者仍需另行安全备份密钥与密码；设备安装、同签名升级和隐私验收仍待完成。

- PR #1 已 squash 合并到 main（`adcb022`），`v0.1.0-preview` tag 与 GitHub Pre-release 已发布。首次云端构建在 setup-android 默认请求已不可用的 `tools` 包时失败，未进入编译/签名。修复为只安装 `platform-tools`，增加 workflow_dispatch 对既有发布 tag 重建；不移动已发布 tag。为从 main 发起重建，release 环境额外允许 main 分支。

- 第二次云端构建确认 SDK 包名应为 `platforms;android-37.0`（与本地 package.xml 一致），并固定新版 Android command-line tools 15859902；仅修复工具安装，编译 API 37 和既有发布 tag 不变。

### v0.1.0-preview publication verified (2026-09-30)

- Published Pre-release: https://github.com/moyin1004/SuirenX/releases/tag/v0.1.0-preview
- Immutable source tag: `adcb0228783a6d2489f1d1f5eac9aa899f2df51e` (PR #1 squash).
- Successful signed build: https://github.com/moyin1004/SuirenX/actions/runs/36688875719 (fixed workflow on main, original tagged source).
- Signed APK, SHA-256 and public certificate report uploaded. Independent local apksigner verification passed v2/v3; versionName=0.1.0-preview, versionCode=1, minSdk=26, targetSdk=36.
- APK SHA-256: `1fde84e2c4bb359cbc6727389b22f7b4c15867da43c19b291e7dec5fab23bdd3`, matching the GitHub Release asset digest.
- Certificate SHA-256: `AF:B8:A5:7C:C8:6D:FC:D5:65:90:E2:E7:14:4F:B5:55:24:1D:85:0F:F6:B8:EB:29:17:58:15:32:41:85:4F:55`, matching the delivered JKS.
- Signed-device installation, upgrade, cloud backup and privacy acceptance remain pending. Private signing files remain outside this repository.

### v0.1.1 release verified (2026-10-04)

- PR #5 was squash-merged to `main`; tag `v0.1.1` points to `1205bc70cb585d695205175f3f9815ad28e33062`.
- Published release: https://github.com/moyin1004/SuirenX/releases/tag/v0.1.1
- Release workflow `37176518919` succeeded and built the signed Android APK from the tagged commit. The APK, SHA-256 file, and public signing certificate report are attached to the Release.
- Independent verification passed: package `io.suirenx.app`, versionName `0.1.1`, versionCode `2`, APK Signature Scheme v2/v3, and zip alignment. APK SHA-256 `14a1c11c2852a60214f50557f898bcc92bf925ca23ea9c376930c60a712ac3d8`; certificate SHA-256 `AF:B8:A5:7C:C8:6D:FC:D5:65:90:E2:E7:14:4F:B5:55:24:1D:85:0F:F6:B8:EB:29:17:58:15:32:41:85:4F:55`.
- Go tests, Proto descriptor compilation, Android Debug build/data-layer unit tests, JavaScript syntax check, and `git diff --check` passed before merge. Real-browser acceptance of the new embedded-Web load/submit states remains deferred as directed by the maintainer.

## 2026-10-03：v0.1.1 需求规划与设计连接复核

- 按维护者本轮决定，将用品/保修提醒、首页待处理入口，以及 Web 资产/用品、超管账号管理、数据库配置文件和受限 API token 纳入 [v0.1.1 PRD](../prd/v0.1.1.md)。Web 与 Android 共用同步账号数据，超管凭据由服务端 secret/environment 配置。
- 审阅当前 TODO：v0.1.0 正式签名/设备/隐私/分发验收与阶段 A 实体设备策略验收仍需要维护者材料或实体设备，无法在本仓库内完成，继续作为外部验收门。
- 本任务初始配置没有 `open-design` MCP 条目。受限沙箱中的签名检查报告失败，但在完整 macOS 签名服务下验证 `/Applications/Open Design.app` 为 `valid on disk`，Gatekeeper 接受为 Notarized Developer ID；因此没有替换应用。只读验证本机留存的 0.24.1 DMG，其内部校验通过，挂载后的应用签名也通过。
- 修复前备份 Codex 配置和完整 OpenDesign 用户数据至 `/Users/bytedance/Library/Application Support/OpenDesign-repair-20261003-before-registration`；配置副本与原件一致，OpenDesign `app.sqlite` 副本 `PRAGMA quick_check` 返回 `ok`。未更改或删除原数据。
- 使用签名应用恢复 Codex MCP 注册，并仅为该服务设置 `pnpm_config_verify_deps_before_run=false` 与外置 Web runtime 环境。直接启动 stdio MCP 执行 `initialize` / `tools/list` 成功，发现 22 个工具；冷启动后应用签名与 Gatekeeper 仍通过。当前 Codex 任务未热加载新增 MCP，需在新任务中读取既有项目/原稿；尚未启动归因 brief、生成设计或更改原稿。
- OpenDesign MCP 恢复与工具层验证已完成；提醒与 Web 实现仍待新任务加载连接后更新设计稿。此轮没有实现提醒、Web/API 或数据库代码；`git diff --check` 通过。

### v0.1.0 发布验收状态更正

- 2026-10-03：维护者确认 v0.1.0 正式发布验收已完成。同步更新 PRD、路线图和 TODO；阶段 A 剩余后台与实体设备可靠性验收继续延期，不阻塞 v0.1.1。

## 2026-10-03：v0.1.1 服务端基础实现

- 保留 `001_init.sql` 原样，新增 `002_web_admin.sql` 管理账号角色/停用状态、文本配置、受限 API token、全局配置大小设置和审计表。升级失败时 002 与后续迁移保持事务回滚；升级测试验证旧账号数据保留及默认值。
- 新增超管环境引导、账号停用/恢复、禁止停用最后一个超管、显式标准输入密码轮换命令。密码轮换不会由普通重启触发；现存 JWT 按 PRD 继续有效直到过期。
- 新增 Web 资产和用品读写 API，写操作经同步服务提交版本事件、幂等记录和 tombstone；版本不一致返回服务器快照供前端手动处理。普通账号按账号隔离，超管可指定目标账号，管理写入记录审计。
- Web 更新归档中的资产/用品只允许提交无其他字段变化的恢复；恢复后才能编辑。显式删除仍允许创建 tombstone，原 Android 同步协议未改变；API 用例覆盖资产归档默认隐藏但可读、归档用品恢复前拒绝修改。
- 新增 UTF-8 配置文件完整覆盖 CRUD 与大小设置；配置 key 不复用。受限 token 只保存散列，创建时明文仅返回一次，按配置 key 授权、限定 Bearer/Query 传输方式，并提供有效期、撤销、最近使用时间、速率限制和 `no-store` 原文读取。
- `GOCACHE=/private/tmp/suirenx-go-cache go test ./...`、资产 Proto descriptor 编译、`git diff --check` 和 `:apps:android:app:assembleDebug` 通过；Android 构建使用本机已缓存的 Gradle 9.6、Android Studio JBR 和在线获取缺失依赖。集成用例覆盖账号边界、停用登录、审计 100 条上限、配置与 token 权限及稳定错误码、Web 幂等/版本冲突、归档恢复前保护、Android 同步读取事件和删除 tombstone。
- OpenDesign 当前上下文调用返回 `Transport closed`；设计原稿更新及依赖它的 Web UI 尚未开始，不能宣称 v0.1.1 完成或发布验收通过。
- 维护者随后通过 OpenDesign 用户端确认 brief：发布产品、小型多页网站、精致科技感。当前任务重试活动上下文与项目列表仍返回 `Transport closed`，无法据此读取或更新既有原稿；已将 brief 和连接状态同步到 PRD/TODO，依赖原稿的 UI 实现继续等待连接恢复。
- 2026-10-03 继续验收：服务端全量 Go 测试、两份 Proto descriptor、Web JavaScript 语法检查、`git diff --check` 和 Android Debug 构建通过。发现 Android 未识别服务端稳定错误 `registration_closed`，补充明确提示“服务器已关闭新账号注册，请联系管理员”及单测；Android 数据层单测与 Debug 构建通过。Web 管理 UI 依赖 OpenDesign 原稿的三项交互仍待设计更新及端到端验收。
- 2026-10-03 OpenDesign 连接复核：桌面 app、daemon health 与预览页均可读取且显示运行，MCP 配置为 enabled，但活动上下文调用仍返回 `Transport closed`。只读比较登记的本地 discovery socket 与进程实际持有的 Unix socket，daemon/desktop 发现端点均只有 1/2 匹配，MCP client endpoint 仍存在且由 daemon 持有。这说明网页可用与 MCP 桥接分离，并有部分登记端点过期的迹象；尚未证明具体关闭原因，也未重注册或重启用户进程。依赖原稿的管理 UI 继续待桥接恢复。
- 随后使用已安装的签名 OpenDesign app 刷新 Codex MCP 注册，注册查询可读，但当前任务里的活动上下文调用仍为 `Transport closed`，发现端点匹配数未变；按 OpenDesign 工作流，当前任务不能热加载新 MCP 状态，需新任务验证连接后继续 UI 设计与验收。没有重启 OpenDesign 桌面进程。


## 2026-10-12：v0.1.2 首批 Android 体验修复

维护者确认本轮四项问题均发生在 Android App；本版本继续以实际 bug 与体验反馈为范围。先更新原 OpenDesign 项目 `suirenx-asset-ui-redesign` 的 `suirenx-asset-redesign.html`，再实施 Android，原稿内的 Web 工作区继续保留。Local Codex 两次生成均成功：首次 run `bf051bfd-7520-4669-8dbf-69dab5686c6e`，随后针对预览中日历未展开的问题补正，run `5ab81766-8811-4c14-b2ec-db2fa973212c`。实际原稿预览验证服役中默认筛选、退役汇总变化、首页全局口径、日期框及日历选择/取消/确认。

- 资产页默认「服役中」，完整与滚动后的压缩总览都基于当前状态、标签及搜索结果计算金额、数量、日均成本和最长持有天；归档筛选只汇总所选归档记录，日均成本与服役中数量为零。首页继续排除归档并汇总全部其它记录。单元用例覆盖默认值、状态、标签、空结果、归档与首页口径隔离；Compose 用例验证压缩总览没有回退成全局金额。
- 实际复现主标签切换时底部指示器先变、正文稍后替换。删除主标签内部 NavHost 的过渡层，以同一个选中状态切换标签和正文；保留外层详情/表单导航、共享 ViewModel、各标签可保存状态和系统返回总览行为。设置页只在子页改变时重置滚动，切回标签继续保留滚动位置。
- 用品期限编辑的两个日期输入框补齐 `fillMaxWidth()`；Compose 边界断言通过，完整 App 的名称、分类、位置、包装到期日、开封日、有效天数等输入框均为 912 px 宽。
- 退役日期改为整行可点击的日历按钮；原生 DatePicker 限定购买日至今天（含边界），UTC 毫秒转换保持 date-only 日期。日历取消不更改草稿，确定才回填，退役确认才保存。模拟器用例验证购买日前及未来日期不可选、取消无回调、选择确认和最终保存各一次。

完整 App 在现有模拟器的本地 Room 中通过正常表单写入两条合成记录：服役中 100 元、退役 50 元，购买日均为 10 月 1 日；通过日历选择 10 月 11 日退役，详情显示持有 11 天。退役筛选显示 50 元/1 项，首页显示 150 元/2 项，切页返回保留退役筛选。设置页真实滚动后的字段位置在标签往返前后相同；系统返回回到首页。未写入生产服务或正式数据库，未更改同步与存储协议。

切页录屏在修复前后各执行「工具→设置→资产→总览」三轮，共 12 次切换。以 30 fps 抽帧并按页面标题区域与底部选中颜色核对，修复前 151 个采样帧中有 25 帧标签/正文错位（每次切换后 1–3 帧）；修复后 144 个采样帧没有此错位。截图、两段录像及帧分析保存在本机验收产物中，未提交生成物。

验证通过：资产/期限/设置单元测试共 50 项（33/5/12，零失败、错误、跳过），资产/表单/退役日历与期限页共 10 个不同模拟器 UI 用例；Android Debug 与两个 feature 的测试 APK 构建、Go 全量测试、asset/m5 Proto descriptor 编译、`git diff --check`。测试开发阶段发现并修正日期控件使用完整日期语义及横向/纵向列表匹配歧义，最终相关用例均通过。已有未发布的服务端/Web 工作保留，未提交、部署或发布 v0.1.2；Android 包版本与签名发布流程尚未调整。实体设备、横屏与大字体仍未验收，待维护者试用反馈。


### 同日补充：资产总览卡片排版

按维护者追加反馈，先通过 OpenDesign 文件编辑更新原入口（版本 40），再修改 Android 资产卡片：左侧总资产金额与右侧日均成本并排；下方服役中数量、已退役数量和最长持有天各自以文字/数字横向排列。保留筛选项数提示；归档筛选提示明确为已归档。日均成本仍沿用原有当前筛选内未归档服役中资产的成本合计，未调整计算规则。

原稿 390 px 手机画布与 Android 模拟器 411/320 dp 均实测对齐、文案和数值完整可见。完整 App 的全部筛选显示 150 元/日均 8.33 元、服役中 1/已退役 1/最长 12 天；退役筛选显示 50 元/日均 0 元、服役中 0/已退役 1/最长 11 天。窄屏验收后恢复模拟器原尺寸；截图保存在本机验收产物中。Debug 构建和 diff 空白检查通过。此次只改卡片布局与对应设计/记录，没有新增业务计算或测试用例；实体设备仍待试用。

### 同日补充：总览卡片视觉细化

维护者反馈上一版卡片观感不佳，继续在原 OpenDesign 入口细化至版本 44，再同步 Android：增加紧凑的「资产概览」标题与绿色圆点，把筛选项数移入顶部灰色徽标；总资产金额略大于日均成本，金额区统一间距；底部用浅灰圆角指标条替代分割线，保留三组文字/数值并排。颜色沿用主题，未修改数据口径与其它页面。

原稿移动预览的卡片实际宽 338 px，三组指标（含最长持有 428 天）无水平溢出；点击全部/已退役仍正确更新汇总。Android 完整 App 的 411 dp 截图和 320 dp 窄屏实测通过，三组指标在同一行，全部筛选显示 150 元/8.33 元及 1/1/12，退役筛选仍显示 50 元/0 元及 0/1/11。最终 Debug 构建与 diff 空白检查通过，模拟器恢复原尺寸。截图保存于本机验收产物，实体设备、大字体与横屏仍待复验；未发布 v0.1.2。

维护者随后将标题旁数量改为「当前标签下数量/总数」，取消右端「当前筛选 x 项」徽标。先更新原稿至版本 45，再在 Android 以灰色数字紧跟「资产概览」；分子使用当前筛选结果，普通页面分母使用全部未归档资产数，归档页分母使用全部归档资产数，业务标签和搜索不缩小分母。原稿实测服役中 `3/4`、全部 `4/4`、退役 `1/4`、空业务标签结果 `0/4`、归档 `1/1`；完整 App 实测服役中/退役 `1/2`、全部 `2/2`，标题与比例在同一行且相距 8 dp。Debug APK 和测试 APK 构建成功；Gradle 的 connected 启动器缺少离线 UTP 缓存，改用已构建 APK 的 AndroidJUnitRunner 直接运行既有筛选/压缩汇总用例，`20/21` 与汇总金额断言通过（1 test）。diff 空白检查通过，截图留在本机验收产物。

## 2026-10-13：Android 窄屏文字溢出修复

根据维护者实体手机反馈，先更新原 OpenDesign 入口至版本 49，再同步 Android 资产页：总资产金额和日均成本都限制为单行，并按可用宽度在 12 sp 至原字号之间自动适配；极端超宽值到达最小字号后以省略号兜底。资产卡片名称改为单行自动横向滚动，首次及每轮等待 2 秒，速度 24 dp/s；短名称由 Compose 的溢出检测保持静止，详情继续显示完整名称。

原稿移动预览以临时长名称和千万级金额检查宽度，修正网格卡片的最小宽度约束后，金额完整单行、长名称限制在卡片内；检查后恢复原演示数据。完整 Android App 在 320 dp 模拟器显示 `¥12,345,678.9` 与 `¥949,667.61`，金额完整单行。长名称前后截图及 12 秒录屏确认横向位移，点击滚动名称仍进入详情且可读完整名称。模拟器的合成测试资产名称/金额及屏幕尺寸均恢复原值，未操作实体手机。

Debug APK 与资产测试 APK 构建通过；AndroidJUnitRunner 直接运行资产页 5 项测试全部通过，新增回归在 320 dp 检查金额与长名称的实际文字布局行数，并断言金额没有截断。截图及录屏保存在本机验收产物中。实体手机安装复验、大字体和横屏仍待验证；未发布 v0.1.2。

### 同日补充：全部包含归档与精简计数文案

按维护者追加反馈，原 OpenDesign 入口先更新至版本 50，再修改 Android：「服役中数量 / 已退役数量」精简为「服役中 / 已退役」；「全部」列出包含归档在内的所有资产，搜索、业务标签、排序和筛选总览使用同一集合，标题比例的分母统一为全部资产数。归档金额参与「全部」的购入总额，日均成本及服役中/已退役计数仍排除归档资产；默认服役中及首页未归档总览保持原口径。

原稿移动预览实测全部 `5/5`、购入总额 `¥33,495`，归档「旧手机」卡片可见；Android 资产单元测试 33 项及 UI 测试 6 项全部通过，新增/扩展回归覆盖全部包含归档、标签筛选、搜索归档后的比例与金额、原首页口径不受影响。Debug APK 与测试 APK 构建及 diff 空白检查通过。

维护者明确授权操作已连接真实手机，成功覆盖安装 Debug 包并保留 App 数据。维护者解锁后，在实际约 359 dp 宽度（1256 px、560 dpi）实测全部包含归档、统一总数、归档搜索与详情只读提示；全部的总额包含归档、首页排除归档、日均成本仍排除归档，金额均完整单行。使用手机上已有长名称的前后截图与 8 秒录屏确认水平位移，同帧短名称区域像素保持一致。所有业务记录未修改，搜索已清除，列表恢复页首及原先服役中筛选；临时屏幕保持唤醒设置恢复原值。截图与录屏留在本机验收产物中，手机个人记录名称和金额未写入仓库。真机切页、期限日期、退役日历及大字体/横屏仍待覆盖，未发布版本。

### 同日补充：能容纳的混合名称仍滚动

维护者指出一个视觉上能够容纳的中英文混合名称仍在滚动。真机回归先复现失败：名称继承 Material 文字样式的 0.5 sp 字距，测量宽度 459 px，而 359 dp 测试卡片内容仅 457 px；这次微小溢出触发了 marquee。原 OpenDesign 入口先更新至版本 51，明确名称字距为零，再同步 Compose 的资产名称 Text；保留原字号、单行和真实溢出才滚动的规则。

同一真机回归修复后通过，既检查临界混合名称能容纳，也检查长名称仍超过卡片宽度。资产页 7 项 UI 回归、33 项单元测试、Debug App 与测试 APK 构建通过。覆盖更新实体手机后，两次间隔超过滚动延迟的截图中，目标名称完整显示，文字区域 RGB 像素差为零。此次长名称的动画条件以布局回归验证，未新增手机业务记录用于动画验收。原稿移动预览与真机截图保存于本机；手机恢复服役中列表页首，临时亮屏设置恢复原值，未发布版本。

### 同日补充：账号密码规则与设计连接恢复

维护者要求密码显示开关移入输入框右侧，密码只使用 ASCII，并在密码框下写出实际校验规则、移除 UTF-8 字节提示。原设计 MCP 连接断开，使用已安装的官方运行时重新注册成功；独立的新 MCP 进程初始化及工具列表读取成功，但当前聊天仍返回旧连接已关闭，无法热加载。按仓库设计先行规则，原稿及 Android 账号页面、客户端密码校验仍待新任务接入后实施，未覆盖更新手机。

已先完成独立的服务端新注册密码规则：8–72 个可打印 ASCII 字符（0x20–0x7E），包含英文大小写字母、数字、英文符号和空格，不强制组合；不自动裁剪空格。注册拒绝中文、emoji、控制字符，失败不创建账号。登录仍验证既有密码散列，保留旧账号兼容；未修改任何已有账号、超管引导或密码轮换。服务单元测试覆盖长度上下界、非法字符、纯字母/纯数字/符号及空格、旧 Unicode 密码登录；HTTP 集成测试覆盖注册拒绝及同名有效重试，Go 全量测试与 diff 空白检查通过。未部署服务，Android 原来的 UTF-8 提示及校验尚未更换。

### 同日补充：账号页密码按钮与规则落地

当前任务已恢复原设计 MCP 读取/写入，先更新既有 `suirenx-asset-redesign.html` 至版本 52，再实现 Android；随后原稿按钮事件补正至版本 54。密码与确认密码框右侧加入 48 dp 触控的眼睛图标按钮，沿用共享显示状态，提供“显示密码 / 隐藏密码”无障碍描述；独立文字按钮和 UTF-8 提示删除。注册框下说明 8–72 个字符，仅允许英文字母、数字、半角符号和空格，不支持中文或换行，不强制字符组合。客户端按 0x20–0x7E 校验、不裁剪密码；登录仅要求非空，保留旧密码兼容。

验证：Debug App 与设置测试 APK 构建通过；设置模块 15 项单元测试通过，覆盖上下界、非 ASCII、控制字符、确认不一致和旧密码兼容；模拟器 1 项账号页交互回归通过，覆盖登录与注册图标切换、保留输入、双密码框共享状态、注册非法字符与按钮禁用。已查看模拟器截图，规则在密码框下、图标在框内右侧。原稿实测注册中文禁用、有效 ASCII 可提交、键盘激活眼睛按钮可切换；浏览器鼠标点按未产生可确认的显示状态变化，不能宣称该路径通过。没有提交真实登录/注册请求，没有改动手机数据或安装手机，也未部署既有服务端规则。首次截图测试在滚动阶段等待，改为键盘收起后捕获，交互测试通过。

## 2026-10-14：资产立体图标与分类选择器

维护者要求参考有数的圆润彩色立体图标，并明确选择 Local Codex、优先复用现成素材。接续上一聊天的原稿更新，读取同一运行的完成结果并在既有原稿实际点击资产详情 → 编辑 → 图标入口；确认本地 PNG 可见、生活分类过滤、取消恢复原图标、确定回填表单。未认定有数使用同一素材库，也未复制其原始图标包。

Android 列表、详情和编辑入口统一使用 Microsoft Fluent Emoji 官方 3D PNG。固定来源提交 `1ffb34c752ecf5d402f04cfb4b392c77f57c54bc`，11 张 256×256 原图随应用离线打包，SHA-256 与下载原图逐张一致；版权与 MIT 许可随 APK 打包，来源记录在 README。12 个既有 `icon_key` 不变；平板沿用手机图片，未知标识仅回退显示、不改存储。没有新增图片上传、图库入口或数据迁移。

选择器改为底部面板，包含全部/数码/生活/出行分类、响应式网格和选中态。点击选项只修改面板草稿，确定才回填表单；取消、系统返回、点击外部或下滑关闭均不提交。编辑页显示当前图标与更换入口；保留现有表单保存、失败保留输入与未保存离开保护。

验证：`assembleDebug` 与资产测试 APK 构建通过，临时缓存缺少 kotlin-dsl 插件，改用已填充用户缓存离线构建成功。`AssetIconPickerTest` 2 项通过（暂存/取消/确定、分类切换保留草稿、未知标识保留、系统返回仅关闭选择器）；`AssetFormScreenTest` 1 项和 `AssetsScreenTest` 7 项回归通过。模拟器 1080×2400 / 420 dpi 约 411 dp，已检查浅色与深色截图；临时改为 480 dpi（360 dp）后两项选择器测试再通过，截图确认三列网格及标题/按钮可读，随后恢复原密度。`git diff --check` 通过。未更新实体手机、未提交或发布版本；未复验更大字体和横屏。

包体：图标原图合计 355,926 字节（约 0.36 MB / 0.34 MiB），APK 内同一批资源占用同样大小，许可文件已确认在包内。当前 Debug APK 为 15,548,770 字节（约 15.55 MB）。本任务开始前的 APK 为 15,462,682 字节，但并非相同源码重建的对照包，因此其总差值不作为本次图标改动的独立净增量；预计增加约 0.36 MB 图像资源，加少量选择器代码。

### 同日补充：有数 Emoji 核验与选择器尺寸收紧

维护者授权控制手机上的有数，后续明确允许将安装包复制到本机临时目录，仅检查内置图标资源。界面同时存在 Emoji 与 3D 图标页签；Emoji 图标在可访问树报告为图像控件。安装包的 `assets/flutter_assets/assets/images/emojis/` 下实际含分类 PNG（例如 `digital/laptop.png`、`digital/headphone.png`）与 `emoji.json` 名称/分类清单，因此此页使用的是 emoji 图案图片，不能因页签名字就认定是系统 emoji 字体。核验后取消图标选择、关闭编辑，未保存或修改其资产；临时安装包已删除，没有将有数素材复制到 SuirenX。

手机 1256 px / 560 dpi 下图标格实测约 53 dp。先由 Local Codex 更新既有原稿至版本 57，再修改 Android：360–411 dp 使用五列，图块固定 54×54 dp、图片 40×40 dp、行距 14 dp；去掉格子下方可见文字，保留图标名称与选中态的无障碍语义。分类不再平分铺满整行，改为随文字宽度的紧凑按钮，视觉高 34 dp、触控高 48 dp。保留全部/数码/生活/出行、选中草稿、取消/返回不提交与确定回填，图片仍为原有 Fluent Emoji PNG，没有新增图库/拍照能力。

原稿的宿主页曾保留旧 iframe 与缺失图片的画面，独立当前原稿预览已验证五列、54 px 图块、所有图片加载及分类/取消/确定回填；未将旧宿主缓存画面当成新版验收。Android Debug 和测试 APK 构建通过，两项选择器交互在约 411 dp 和 360 dp 模拟器各通过，已检查浅色、深色和窄屏截图；模拟器密度恢复原值。实体手机只核验有数，未安装更新 SuirenX。此轮没有更换或新增图片，Debug APK 仍约 15.55 MB。

### 同日补充：资产页操作区压缩成一行

维护者要求参考有数的排布，将资产状态筛选、“我的资产”标题/搜索/排序、状态搜索摘要压缩为一行。先由 Local Codex 更新既有唯一原稿，再同步 Android：左侧全部/服役中/已退役/已归档状态标签，右侧固定搜索与排序图标；筛选区域可横向滚动，标题和摘要重复行删除。既有标签筛选继续保留；列表与展开/滚动紧凑概览的统计口径不变。

排序字段和方向集中在同一菜单，当前项有选中标记，升序/降序为显式选择，重新选择当前方向不反转。搜索展开为返回/输入/清除，关闭后保留查询，并通过搜索图标强调背景和无障碍状态描述提示查询仍生效。默认操作区随列表吸顶，搜索/排序状态与原有生命周期筛选持续协作。

实际原稿预览已检查单行排布、排序菜单/升序选中与再次选择、搜索展开/关闭保留 Mac 查询；概览同步变为 1/5，且列表只保留匹配记录。主预览已切到新版资产页。Android Debug 与测试 APK 构建通过，8 项 `AssetsScreenTest` 通过，覆盖既有归档/搜索、长名称金额、滚动紧凑概览、本机失败重试、排序字段，以及新增 359 dp 下四项筛选和两个图标同排、方向选择幂等与查询保留。初次截图发现排序图标字体缺少所选字形，已改用 `SuirenIcons.Sort` 原生矢量箭头并重建、复验截图；未增加图标字体或依赖。`git diff --check` 通过。仅安装模拟器，未安装实体手机或更改业务数据。

### 同日补充：独立平板图标与 16 个常用图标

维护者要求手机、平板不要共用图标并增加常用图标。先通过 Local Codex 更新同一原稿，再同步 Android。`phone`、`tablet` 等 12 个既有标识保持不变，平板改用项目原创的横屏 SVG / Android VectorDrawable；两者路径、透明度和渐变相同。新增鼠标、打印机、电视、音箱、麦克风、电池、椅子、沙发、灯泡、眼镜、运动鞋、扳手、背包、行李箱、汽车、摩托车，共 28 个可选图标，仍按数码/生活/出行分类。16 张新增 Fluent Emoji PNG 来自原固定提交，未引入额外依赖；27 张 PNG 与许可离线随包保留。

原稿实际预览检查全部 28 个图片成功加载、手机/平板形状不同、选择平板确认回填，以及 390 px 浅色和 360 px 深色五列布局无横向溢出。预览发现深色确认按钮文字与背景同色，已在原稿选择器范围修正，最终版本 60。Android 保持 54 dp 图块、40 dp 图片、紧凑分类按钮和确认/取消语义，移除平板沿用手机的说明。未改数据结构或同步协议，公共同步服务已有 `icon_key` 字符串传递路径。

验证：Android Debug / 测试包构建与 33 项资产单测通过；表单保存测试覆盖相机、手机、平板、打印机、摩托车，创建后重新打开再编辑仍保留标识。模拟器约 411 dp 下 3 项选择器与 8 项资产操作区交互回归通过，360 dp 下 3 项选择器测试再通过，包含独立平板资源、三个分类的新图标、最后一项摩托车切换分类后保持草稿、确认与重开、未知标识与返回兼容。浅色/深色实际截图均检查，随后恢复模拟器密度。未更新实体手机，未提交或发布；更大字体/横屏未复验。

包体：新增 16 张官方 PNG 合计 423,861 字节。已逐张检查 APK 中字节与官方原图一致。紧接上轮 Debug APK（15,548,770 字节）到本轮（15,781,582 字节）净增 232,812 字节，约 0.23 MB / 0.22 MiB；这是当前 Debug 构建差值，正式 Release 的净增量仍需相同配置构建对比。

### 同日补充：通用物品图标作为第一项与新建默认

维护者要求增加默认物品图标并放在第一个。先更新既有原稿，再同步 Android：增加固定 Fluent Emoji 提交下 `assets/Package/3D/package_3d.png`，稳定标识 `item`，名称「物品」，分类「生活」。在全部/生活分类均排第一位，总计 29 个图标（28 PNG + 1 平板矢量）。新建表单状态、表单转换与 `NewAsset` 的默认标识统一为 `item`；已有资产编辑读取存储值，历史资产/备份/远端缺省解析仍保留原 `devices` 兼容值，不重写旧数据。未知图标仅显示回退到通用物品，仍保留原标识。

原稿实际预览确认新增资产默认显示物品、打开选择器第一格选中物品、原有笔记本编辑仍显示笔记本。同步修正原稿新建页标题为「新增资产」。Android Debug / 测试包与 33 项资产单测通过；默认物品未操作图标也可创建，重开和编辑保留标识，旧图标保存测试持续通过。3 项模拟器图标选择器回归通过，新增断言检查全部/生活第一格位置及默认选中、取消恢复，实际截图已检查。APK 内 Package PNG 字节与官方原图一致，源图 31,112 字节。`git diff --check` 通过。仅安装测试模拟器，实体手机复验仍待完成。

### 同日补充：设置首页卡片高度收紧

维护者要求设置页的卡片高度都缩小。先通过 Local Codex 更新既有原稿，再同步 Android 首页全部入口：账号、同步、备份与恢复、个性化、关于、服务器地址。卡片垂直留白从 16 dp 减到 4 dp，入口最小高度从 52 dp 调至 48 dp，标题/说明间距从 4 dp 调至 2 dp，双项卡片取消分隔线两侧额外 12 dp 间距，圆角改为 20 dp。基础单项约 56 dp、双项约 105 dp；实际高度随字体内边距与多行内容自然增高，不固定裁切文本。通过首页调用的 `compact` 参数限定范围，子页面保持原尺寸与业务行为；既有同步按钮调用改为具名 `onClick`，事件不变。

实际原稿检查 390 px 浅色、360 px 深色无横向溢出，入口行均为 48 px，单项含边框为 58 px；七个入口均可进入及返回。同步修正首页提醒说明重复的「天」单位。Android Debug 与设置测试包构建通过，新构建安装后 4 项现有账号/备份恢复交互回归通过。模拟器真实 App 首页及滚动到底部截图检查通过；服务器地址可进入并用系统返回回到设置，外观可切换深色。额外检查 360 dp / 1.3 倍字体的深色首页，备份说明换行后卡片自然增高、文字完整；原字体 1.0、密度 420 dpi 与跟随系统主题随后恢复。`git diff --check` 通过。未更新实体手机，未提交或发布。

### 同日补充：当前 Debug 更新安装到实体手机

维护者明确要求安装到手机。确认唯一连接的实体手机后，以 `adb install -r` 原地覆盖安装当前 Debug APK，返回 Success；安装前后版本元数据均为 0.1.1 / versionCode 2，本次包含未发布的资产图标、单行操作区、设置卡片与账号体验更新。手机已安装 APK 的 SHA-256 与本机构建一致：`157a0e7e190f3c2f283f1b4bdd462828394f1faa7d60464736d0162d3ed32253`。随后启动 MainActivity，活动状态确认其为前台 resumed。

没有卸载或清除数据。安装前后本机与远端缓存数据库及 WAL/SHM 文件均仍存在；本次只核对文件名，不读取数据库记录。安装前数据库导出备份被自动审批拒绝，原因是安装授权不覆盖私人数据库向电脑导出，因此未导出备份，并继续完成已授权的保留数据安装。空临时备份目录已移除。实体手机各新增交互的完整复验仍待完成，安装成功和前台启动不替代交互验收；未提交或发布版本。

## 2026-10-15：消费电子图标扩充与设置卡片高度回调

维护者要求补充显示器、电源、硬盘、空气净化器、扫地机器人等消费电子产品图标。先通过 Local Codex 更新同一原稿，再同步 Android；新增 16 个项目原创 SVG / VectorDrawable，另包含路由器、充电器、充电宝、插线板、投影仪、NAS、迷你主机、扩展坞、风扇、加湿器与吹风机。图标库共 45 项：28 个原有 Fluent Emoji PNG、17 个原创矢量（含原平板）。原稿与 Android 的 16 组新增路径逐一比对一致，45 项标识/标签/分类逐项一致；默认物品、已有标识、离线资源、选择草稿和未知标识兼容保持不变，没有新增依赖、上传或存储功能。来源与许可更新在 README 和原稿 SOURCE.md。

维护者同时纠正设置卡片诉求为「加高，左右宽度不用变化」。临时的加宽调整已恢复：左右外留白仍为 16 dp，首页卡片上下内边距从 4 dp 增至 8 dp，入口行仍至少 48 dp。单项基础约 64 dp、双项约 113 dp，说明换行可继续增高。原稿 390 px 下六张卡片宽度均为原有 338 px、单项高 66 px、双项高 114 px（含边框）；Android 360 dp 实际截图已检查。

验证：Debug 应用/资产测试包构建与 33 项资产单测通过；保存测试覆盖全部 16 个新标识，创建、重开、再次编辑均保留值。4 项选择器交互在约 411 dp 与 360 dp 各通过，覆盖新图标全部可选、分类切换保留草稿、45 项长列表滚动、确认后重开、默认物品与未知标识。原稿 45 张图像加载、末项选择及确认回填、390 px 浅色和 360 px 深色显示已检查；模拟器新图标与加高设置截图已检查，密度已恢复。`git diff --check` 通过。

新增矢量 XML 源合计 55,801 字节；当前 Debug APK 为 16,211,082 字节，SHA-256 为 `305a967b0fc7abca9243e73bcdae92fd32bdd7108ebf958291529aa5e68d4cb5`，不将跨轮 Debug 文件大小差作为纯图标净增量。此前手机截图导出被自动审批拒绝，视觉验证使用原稿与模拟器，没有重试导出私人手机画面。安装准备时两次设备检查均只发现模拟器，实体手机当前未连接；本轮尚未安装手机，待重新连接后以保留数据方式更新。未提交或发布。

### 同日补充：重新连接后完成手机更新

维护者确认手机已重新连接后，设备检查确认目标实体手机在线，以 `adb install -r` 覆盖安装上述 45 图标与加高设置卡片的 Debug 包，返回 Success。已安装 APK 的 SHA-256 与上述构建完全一致；启动 MainActivity 后，活动状态确认其处于前台 resumed。采用保留数据的覆盖更新，没有执行卸载、清除数据、数据库导出或手机截图导出。实体手机具体页面与新增交互的完整复验仍待完成，安装成功与前台启动不替代交互验收。

## 2026-10-15：v0.1.2 发布前 review，暂缓发布

维护者要求先 review，无更多待办时发布 v0.1.2。本轮检查 `feat/v0.1.2` 相对 HEAD 的工作区差异及其相对已发布 v0.1.1 的发布条件；发现两项可复现问题，因此未创建发布提交、tag 或 GitHub Release，未修改正式服务或业务数据。

- **P1，认证限流缓存内存放大**：`auth.Service.registrationBudget` / `loginBudget` 把完整账号名拼入键；注册在长度校验前扣减预算，且对端预算耗尽后仍先创建账号键。隔离 Go overlay 测试向同一来源提交 12 个各约 1 MiB 的无效账号名，前 10 个返回无效账号、后 2 个返回限流，缓存仍有 13 个键，键内容合计 **12,583,153 字节**。4096 个键的数量上限无法限制键字节总量；注册键可保留一小时，存在未认证请求耗尽内存的风险。应将调用方输入转换为固定长度键，保留双维度和失败请求计费，并补充回归。
- **P2，配置正文大小与编码后请求上限不一致**：隔离临时 SQLite 和真实本机 HTTP 服务中，将配置上限设为 10 MiB；7 MiB `a` 正文的 JSON 请求为 7,340,079 字节，创建返回 **201**；同样 7 MiB 的双引号正文编码后请求为 14,680,113 字节，HTTP 层按 Content-Length 直接返回 **413**。服务允许的正文仍可能因 JSON 转义超过 12 MiB 请求体上限；现有测试只比较两个常量，未覆盖真实传输边界。修复需明确编码前后限制并同步规则与说明。

基础验证通过：`go test ./...`；Android `assembleDebug` 与资产/设置单测（33 + 15 项，0 失败）；asset/m5 Proto descriptor；Web JavaScript 语法；`git diff --check`。上述缺陷复现使用临时测试与隔离数据库，没有向仓库添加临时测试源码，也没有连接正式服务。真实 HTTP 服务已停止，临时数据库已清理；本轮未新增设备交互或视觉验收证据。

发布条件同时核对：Android 仍为 `versionCode=2` / `versionName=0.1.1`，实际发布前需递增到新版本；现有原稿搜索未找到“审计日志”或 `10485760`，与 TODO 中待补原型的记录一致。Web 原型/浏览器和实体设备剩余验收继续保留，未宣称完成。GitHub 访问成功，远端当前最新 Release 为 v0.1.1，尚无 v0.1.2。

### 同日补充：修复两项 review 问题

维护者要求修改后，在共用 `internal/ratelimit` 内将缓存键改为 `[32]byte` SHA-256 摘要，调用方继续提供原有命名空间与账号/对端等维度。最多 4096 个桶的键内容上界为 128 KiB，桶状态和 map 开销另计；无效输入和已被限流的请求继续消耗原有预算，缓存不保留原始超长账号名。新增 `TestAllowBoundsRetainedBytesForOversizedKeys` 在修复前复现 12 个桶保留 12,582,926 字节，修复后通过；`TestOversizedInvalidAccountsStillConsumeRegistrationPeerBudget` 确认同一来源的前 10 次超长无效注册返回无效账号、后续仍返回限流。既有账号/对端隔离、大小写合并、令牌恢复、过期清理与桶数量上限测试保持通过。

HTTP 请求体上限由 `6 × domain.MaxConfigContentBytes + 2 MiB` 推导，当前为 62 MiB（65,011,712 字节），支持字符串单字节编码为 `\u0000` 的六倍最坏转义；服务层的解码后正文上限仍为 10 MiB。同步更新 AGENTS、架构说明、部署指南与 Nginx 可替换示例；该传输上限全局生效，包括认证前缓冲请求，实际代理配置仍需在部署时核对。

新增 `TestConfigContentBoundariesOverHTTP`，使用生产构造器配置的上限、预绑定本机 TCP listener、实际 Hertz HTTP 解析与生成路由、临时 SQLite。修复前 10 MiB 双引号正文（20,971,565 字节请求）返回 413；修复后创建返回 201，读取返回的正文与原输入一致。10 MiB NUL 正文（62,914,613 字节请求）更新返回 200 且正文保持一致；正文多 1 字节返回服务层 `413 config_too_large`；只发送超过请求上限的 Content-Length 头即返回传输层 413。覆盖创建、更新、编码与解码两种边界，测试结束停止服务并清理临时数据。

本轮 `gofmt`、`go test ./... -count=1` 与 `git diff --check` 通过；Go 全量为重新执行，非缓存结果。Android 与 Web UI 未作修改，沿用本条前述构建验证，未新增设备或浏览器交互证据。本轮只修复两项代码问题，尚未提交、发布或部署；TODO 中其余设计一致性、设备与浏览器验收保持未完成状态。

### 同日补充：按维护者指令准备发布 v0.1.2

维护者随后明确要求发布。Android 版本更新为 `versionCode=3` / `versionName=0.1.2`，Web 版本标记同步为 0.1.2。发布范围为本分支的 Android 体验、离线图标、密码规则、Web 表单修复、只读审计日志、共享限流及配置大小边界；不自动部署正式服务器。原稿一致性、浏览器和实体设备剩余验收继续在 TODO 中追踪，不因发布而勾选完成。

最终源码验证重新通过：Go 全量非缓存回归（含实际 TCP HTTP 配置正文边界）、Android Debug 构建、33 项资产与 15 项设置单测、asset/m5 Proto descriptor、Web JS 语法、Markdown 本地链接和差异空白检查。GitHub `release` Environment 与四项签名 secrets 均存在；沿用现有受保护签名任务，不读取或修改签名秘密。提交排除 IDE 的 `bin` 副本、运行数据库、APK 和本地部署信息。签名产物完成与正式发布证据待后续补记。

### 同日补充：v0.1.2 正式发布与签名产物核验完成

- [PR #7](https://github.com/moyin1004/SuirenX/pull/7) squash 合并到 main，发布提交 `0b424f2ef2be88e48e593ad162a58aad8bcd0f69`；其源码树与已验证功能分支一致。不可变 tag `v0.1.2` 指向该提交，[GitHub Release](https://github.com/moyin1004/SuirenX/releases/tag/v0.1.2) 为正式版本（非 draft、非 prerelease）。
- [Release APK 构建 38690347291](https://github.com/moyin1004/SuirenX/actions/runs/38690347291) 成功，构建源码为上述发布提交。独立下载正式产物后，v2/v3 签名、zipalign、包名 `io.suirenx.app`、`versionCode=3` / `versionName=0.1.2` 均通过；APK 内包含 Fluent Emoji MIT 许可。
- APK 为 **11,465,314 字节**，SHA-256 为 `8304a22ef82a1967a7139af21a3176b9fd293b785f5ee73b4d30b1ea39f4f38f`。签名证书 SHA-256 为 `afb8a57cc86dfcd56590e2e7144fb555241d850ff6b8eb291758153241854f55`，与从 v0.1.1 公开发布资产读取的证书摘要一致，未更换正式签名。
- 已上传 `app-release-signed.apk`、可直接配合文件名使用的 SHA-256 文件与证书摘要；重新从正式 Release 下载三个文件，逐一比对与本地已核验资产相同。发布说明包含能力变化、剩余验收、正文/传输上限和未部署正式服务的边界。
- 发布期间用户询问未提交文件：检查确认只有 32 个 IDE `bin` 源码副本，逐个与已提交源码相同，没有遗漏业务代码。提交 `b441d48` 为这三个目录补充 `.gitignore` 规则，保留本机文件、不改实际源码；不移动发布 tag。发布记录与 README/TODO/版本规划作为后续文档提交保留在 main。

本次完成 GitHub 源码与 Android 正式包发布，没有部署正式服务器、执行手机安装或追加设备/浏览器验收。剩余事项仍在 TODO 中保持未完成状态。

### 同日补充：按维护者指令部署 v0.1.2 服务端

维护者随后要求服务器也部署。从不可变 tag `v0.1.2`（发布提交 `0b424f2ef2be88e48e593ad162a58aad8bcd0f69`）导出仅含跟踪服务端文件的源码包，确认不含环境、运行数据库、构建产物或 AppleDouble 元数据；归档、目标构建树与实际二进制提供的 JS/CSS 均与发布源码哈希一致。服务器原生启用 CGO 完成 Go 全量非缓存回归与编译；隔离 SQLite 中验证启动、密码规则、配置总上限、限流和审计权限（未认证 401、普通账号 403、超管 200），未用于写入正式库。

切换前保存受限旧二进制、SQLite 一致性备份和代理配置备份，备份目录为 0700、文件为 0600；隔离恢复副本与备份逻辑摘要一致，完整性均为 `ok`。短暂停服后替换二进制并恢复服务，同时为站点代理补充 62 MiB 请求体限制，配置检查及重载通过。切换脚本保留失败时恢复旧二进制和代理配置的路径，本次未触发回滚；未删除、改写数据库或修改迁移历史。

部署后实际运行进程与新二进制哈希一致，Supervisor 为 RUNNING，loopback 与 HTTPS 健康均返回 200；管理员重新登录成功，重启前签发的 JWT 继续可用；审计读取超管返回 200、匿名返回 401，保留上限为 100；失败登录预算耗尽后返回 `429 too_many_attempts`。配置大小保持原有设置并受 10 MiB 总上限约束；通过代理的 2 MiB 未认证请求到达应用认证层并返回 401，未创建生产测试记录。部署前后数据库逻辑内容摘要相同、完整性为 `ok`，迁移仍为 001/002。

从开发机独立复查外部 HTTPS：首页、健康、JS/CSS 均为 200，资源哈希与发布源码一致；匿名审计请求为 401。检查完成后清理本次暂存源码、二进制和测试/恢复数据库，保留受限备份及部署证据；再次确认实际进程和健康状态。主机、目录、备份文件名、二进制及代理哈希等私有运维细节仅记入忽略的本机部署记录，未加入公开说明。

本轮没有新增产品代码或修改通用部署策略，没有执行浏览器页面视觉验收或 Android 设备验收；相应 TODO 保留未完成状态。

## 2026-10-17：v0.1.3 原生 iOS 与 iPad

维护者授权在 `codex/v0.1.3` 复刻当前 Android 功能并兼容 iPad。交付 iOS 17+ SwiftUI 通用工程及无第三方 Swift 依赖的 SuirenCore。包括资产的 45 个稳定图标、金额/日期/标签/渠道/保修/备注、真实统计、搜索/标签交集/排序、退役与启用、归档与恢复、独立删除；用品期限的开封有效期、实际到期日、可空位置、状态/分类/期限筛选；账号、服务器、主题、临期阈值及 Android JSON v1 备份恢复。没有改动 Android、Go 或公共 IDL，未发布、部署或接触生产业务数据。

SQLite 是唯一业务数据源，`LocalStore` actor 串行访问，业务写入与 journal、冻结批次及响应确认分别原子提交，HTTP 不持有事务。持久化批次限制 100 条并重用幂等键；删除保留 tombstone；旧响应不覆盖新本机修订；冲突逐条选择本机/远端/双方。切换同步目标前自动保存本机数据与旧恢复元数据，登录和选地址不会上传。凭据仅存非同步 Keychain，使用 `AfterFirstUnlockThisDeviceOnly`，绑定签发地址；备份不含凭据。后台使用系统 app refresh 请求，手动同步、前台定时和修改后合并触发可用，不承诺系统准点执行。

| 验证层次 | 结果与边界 |
| --- | --- |
| Swift 核心 | 21 项通过；含日期/整数金额、SQLite 原子回滚/重开/拒绝降级、Android 备份/空白编号拒绝/UTF-16 长度兼容、持久化重试/取消/迟到响应、恢复保护、205 条混合记录分为 100/100/5、账号隔离、冲突双方保留及最大长度名称、tombstone。停用账号 401 映射由 URLProtocol 响应测试覆盖。 |
| 真实 HTTP | 隔离本机 Go 服务上的核心往返通过；原生 UI 从注册、手动预览开启，到双端冲突和双方保留、退出后本机记录仍在均有实际 HTTP。测试没有写入生产数据。 |
| 构建 | 通用 Debug 已在 iPhone/iPad 模拟器安装运行；最终设备架构 Release 未签名编译通过。Go 全量测试、Proto descriptor 与 `git diff --check` 通过。未修改 Android，未将已有 Android 设备证据算作 iOS 验收。 |
| 原稿 | 原 OpenDesign 唯一原稿 `suirenx-asset-redesign.html` v72–73 已先补充 iPad 侧栏/宽窄布局并做真实浏览器预览。后续 MCP `Transport closed`，没有另建平行原稿。原稿预览与原生验收分别记录。 |
| 原生运行 | 已有 iOS 26.5 iPhone 17 与 iPad Air 模拟器：资产/用品完整生命周期、图标编辑、空位置、重启持久化、Files 真实导出→删除→导入预览→安全备份恢复、账号密码眼睛、地址健康探测、显式同步/冲突、跨页查询状态与主题重启持久化均通过。iPad 整套 6 项通过；iPhone 5 项通过、iPad 专用项跳过。后续独立重跑同步项通过。全屏截图补验排除了 XCTest 应用截图在旋转/调整窗口后的裁切问题，日志与附件见本机记录。 |
| iPad 自适应 | 侧栏、横竖屏、最大可访问性字号及系统窗口拖拽缩至小于 700 pt 后草稿保留/保存/用品导航通过。窗口验证使用真实系统尺寸，没有注入 app 宽度。最大字号 iPad 表单保存使用原生 Command-S；普通字号触屏保存另有覆盖。 |
| 尚未验证 | 开发团队签名和实体 iPhone/iPad 安装、实体设备系统长期后台执行/低内存行为。未把 Release 编译或模拟器通过称为这些证据；App Store 发布与生产部署不在本次授权范围。 |

原生验收曾复现切换侧栏后旧详情遗留与 iPhone 底栏覆盖底部操作，分别通过根导航路径切页清空、底栏参与实际高度布局修复。注册输入异常经录屏定位为系统强密码推荐面板占据键盘；自动化关闭推荐后正常输入，保留正式 app 的密码自动填充语义。最终双端连续注册曾触发隔离服务正常的 `429`，客户端显示限流提示；不修改限流规则，恢复后单独复跑。核心新增边界均先复现失败再修复：停用账号文案、空白编号导入、UTF-16 长度和最大名称冲突副本。

维护者明确告知 Xcode 也在下载运行时，后续仅复用已有环境，没有重复下载。先前自动审批拒绝的管理员级模拟器系统服务重启未执行，未重试或绕过。设备 ID、临时日志与测试附件保存在忽略的 `IOS-VERIFICATION.local.md`；临时诊断代码已移除。

## 2026-10-18：v0.1.3 UI 反馈与设计连接分层验证

维护者要求统一 iOS 中间内容与上下背景、将主页面标题移至顶部并左对齐、移除总览和设置内容区的重复标题，以及让 Android 设置首页采用现有 iOS 的分组列表样式。三项均已保留在 TODO；本轮没有修改应用 UI 或设计原稿。

当前聊天的 OpenDesign `get_project` / `get_artifact` 持续返回 `Transport closed`。使用 `codex mcp get open-design --json` 的实际 command、args、env 启动独立只读 stdio 探针：沙箱内 25 秒未收到握手响应；沙箱外 `initialize` 成功、`tools/list` 返回 22 个工具，`get_project` 成功读取原项目 `suirenx-asset-ui-redesign`。随后当前聊天再次读取原稿仍为 `Transport closed`。独立探针结束已关闭其子进程，没有发起生成、编辑原稿或业务数据写入。

本次证据证明独立连接可用、当前聊天工具连接仍关闭；沙箱内超时不能据此推断服务损坏。登记的 socket 文件缺失也不能独立证明启动链不可恢复，因为相同注册参数在沙箱外成功建立连接。受限环境中 `codesign` 的失败尚未经本轮完整 macOS 签名复核，不作为重装依据；没有更换应用、改注册或重启用户服务。

以后先按「注册配置 → 独立握手/工具/项目读取 → 当前聊天原稿读取 → 实际预览」定位。独立连接成功而聊天失败时，先重建 Codex 连接；只有独立连接也失败才排查注册、端点、运行时。历史 22 个工具仅是本次观测，不是未来版本必须保持的固定数量。原稿尚未更新，因此遵循设计先行规则保留依赖的 iOS/Android 修改；需重新进入可用聊天后读取同一主稿、完成设计和应用验证。

### 同日补充：v0.1.3 背景、主标题与设置分组完成

本轮聊天成功读取同一 OpenDesign 项目及 `suirenx-asset-redesign.html`，沿用维护者此前选择的 Local Codex 更新唯一主稿。先在真实浏览器确认资产页顶部标题与设置三组列表，再修改应用；额外核对了原稿 iPad 侧栏深色预览，没有另建平行原稿。

iOS 将页面、导航栏、上下安全区及编辑弹窗统一铺设主题背景。总览顶部保留「燧人」，资产 / 工具 / 设置各用当前页名作为顶部左对齐、垂直居中的标题，设置内容区移除重复大标题。实际截图发现系统工具栏会将左侧标题折叠成省略菜单，因此改用安全区内的明确标题栏，保留资产新增和 iPad 侧栏切换。主题选择原先在未订阅设置变化的 App 层读取，现移到观察 `AppModel` 的根视图，浅深色切换立即生效。iPad 侧栏按钮与实际宽窄布局使用同一判定，窗口缩窄保留编辑草稿。

Android 总览移除重复「总览」，资产 / 工具 / 设置顶部名称分别取代「燧人」。设置首页对齐 iOS：账号 / 同步、备份 / 外观 / 临期提醒、服务器 / 关于三组圆角列表卡片；加入轮廓图标、状态说明和箭头，保留原有入口与真实状态。未改动业务数据模型、数据库或同步协议。

验证结果：

- Android Debug 构建、15 项设置单测通过；既有模拟器直接运行原生测试 APK，4 项账号 / 备份 UI 测试通过，补存设置首页浅深色截图。Gradle 的离线测试调度缺少 UTP 依赖，因此使用已构建 APK 的系统 instrumentation 执行，未把调度失败记录为测试通过。
- iPhone 3 项原生 UI 测试通过：四个主标题与浅深色、设置跳转 / 主题重启持久化 / 横屏、资产与用品完整生命周期。iPad 3 项主标题 / 设置 / 最大动态字号测试通过，最终追加真实系统窗口缩至小于 700 pt 的草稿保持 / 保存 / 用品导航及主标题复验，两项均通过。
- 已查看 iPhone / iPad 与 Android 原生截图；iPhone 设置页顶部、中部、底部空白处取样，浅色均为 RGB 247/247/242，深色均为 31/31/28。原稿预览、原生组件截图和模拟器完整页面证据分别保留。
- 最终 iOS 通用模拟器构建通过。Swift 核心 21 项中 20 项通过、依赖隔离 HTTP 服务的 1 项跳过；Go 全量回归（缓存结果）、asset Proto descriptor 与 `git diff --check` 通过。

截图、测试结果包与具体命令保存于忽略的 `IOS-VERIFICATION.local.md`。本次为 UI 修正，没有替代实体设备、长期后台或发布验收；相应未完成事项仍在 TODO 中保留。

### 资产标签入口收起为右侧图标

维护者追加要求把资产页的标签选择放到右侧，与搜索、排序并列。先通过 Local Codex 更新同一 OpenDesign 主稿，真实预览确认三个图标、连续多选和选中数量，再实现到 iOS / Android。移除常驻横向标签行，点击筛选图标展开多选菜单，选中后高亮并显示数量；菜单提供「全部标签」清除和「完成」关闭。关闭菜单、切换页面保留选择，清除标签不清除搜索；原有多标签交集、状态和排序叠加规则保持不变。选项覆盖现有标签和已选标签，避免数据变化后残留筛选无法取消；无选项时显示「暂无标签」。

Android 320 dp 下三个操作图标同排，左侧状态标签保留横向滚动以保证点击区域。原生 UI 回归验证多选交集、菜单重开、搜索叠加、清除及窄屏操作，共 9 项通过；资产单测 33 项与 Debug 构建通过。iPhone 与 iPad 分别通过真实资产创建 → 菜单多选 → 单一匹配结果 → 切页保留 → 搜索叠加 → 清除标签的原生验收，已查看菜单展开和选中后列表截图。同步验收脚本中原先直接点击常驻标签的位置也更新为菜单路径；本轮未重新执行依赖隔离 HTTP 的整套同步验收。

具体日志、结果包与截图路径补记于 `IOS-VERIFICATION.local.md`；实体设备验收仍待后续。

### 实体 iPad 开发签名、安装与启动

维护者在连接的 iPad 上开启开发者模式、登录 Xcode，并明确授权创建开发证书及配置文件后，使用其 Personal Team 自动签名构建设备版。签名严格验证通过，实体 iPad 成功安装 `io.suirenx.app` 0.1.3（1），独立设备应用列表确认版本。首次启动受系统开发者信任阻止，维护者完成信任后再次启动成功；进程检查及真实设备截图确认总览与侧栏显示。

本次完成安装与首次启动验证，未在实体设备写入业务测试数据。完整业务流程、旋转/分屏/大字号、长期后台及实体 iPhone 仍待验收；此前模拟器结果单独保留。个人签名有效期及设备、签名和日志信息仅记在忽略的 `IOS-VERIFICATION.local.md`，未持久化到 Xcode 工程或仓库。

### 实体 Android 手机更新

维护者要求更新安卓手机后，重新构建当前工作区 Debug APK，核对手机原有安装包与新包签名一致，再以保留数据方式覆盖安装成功。启动返回正常，实际手机截图确认新的设置标题与三组列表卡片、原有账号及设置仍显示；安装前后应用 UID、数据目录和首次安装时间保持一致。未执行卸载、清除数据或业务记录编辑。

此次安装包含本轮主标题、设置分组与标签筛选入口修改；Android 版本元数据仍为 0.1.2（3），没有借安装任务执行版本发布。具体设备、截图、构建日志与 APK 摘要保存在本机忽略的验收记录，完整交互测试沿用前述模拟器证据，不将单次真机启动扩大为完整业务验收。

### 关于页安装包信息与 Android 紧凑方框工具栏

继续维护者的关于页需求，并追加 Android 资产页标签、搜索、排序按钮缩小视觉间距及圆角正方形底框。先沿用 Local Codex 更新既有唯一 OpenDesign 主稿，真实浏览器预览确认版本号 / Build 号两行及三个紧凑按钮；原稿版本值明确标为安装包占位信息，设置入口移除旧演示版本。未新建平行原稿。

Android 关于页通过当前应用 Context 的 PackageManager 读取 versionName 与 longVersionCode；API 26–27 回退 versionCode，缺少版本名时显示「未知」。iOS 通过 Bundle.main 读取 CFBundleShortVersionString / CFBundleVersion，关于入口与详情使用同一实际版本来源。保留描述及开源许可，没有调整 Android 0.1.2（3）或 iOS 0.1.3（1）的发布元数据。

Android 三个工具按钮共用 48 dp 点击区、内部 40 dp 正方形底框、12 dp 圆角，相邻底框间距 8 dp。底框使用主题色，保留选中高亮、标签数量徽标、多选交集、搜索条件和显式排序方向；左侧状态标签继续横向滚动。

验证：

- Android Debug 与相关测试 APK 构建通过；设置 2 项、资产页 9 项原生 UI 回归通过，包括窄屏同排、菜单多选、搜索与排序叠加；关于页测试完善主题背景后单独重跑通过。已检查窄屏工具栏、选中徽标及关于页浅深色截图。关于页组件测试读取测试宿主包自己的元数据（缺版本名 / Build 0），不将其称为正式应用包 0.1.2 / 3 的运行截图。
- iPhone 与 iPad 各 1 项关于页原生 UI 验收通过，分别核对实际版本 0.1.3、Build 1、设置入口版本一致及许可保留；浅深色截图均已检查，iPad 保留侧栏布局。iOS 通用模拟器目标与复用既有开发签名的设备目标构建通过。
- Swift 核心 20 项通过、依赖隔离 HTTP 服务的 1 项跳过；`git diff --check` 通过。未改动 Go、IDL、数据库或同步协议，本轮未重复无关服务端门禁。
- 真机覆盖安装命令被自动审批拒绝，理由是本轮请求未明确授权实体设备部署及进程重启。未执行覆盖安装或重启，未通过其他方式绕过；待维护者明确确认后安装并核对正式包显示。

具体日志、结果包、截图与部署边界记于忽略的 `IOS-VERIFICATION.local.md`。工作区原有以及本轮期间出现的其它修改均保留，未提交、发布或部署服务端。

### Android 服务器地址对齐 iOS

维护者要求 Android 设置页的服务器地址 UI 与交互对齐当前 iOS。先通过文件编辑更新既有 `suirenx-asset-ui-redesign` 项目的唯一入口 `suirenx-asset-redesign.html` 至 v77，再在真实浏览器预览服务器列表、添加弹层、测试期间锁定、保存后返回列表及详情分组。没有创建平行原稿。

Android 列表只展示已保存地址、当前选择标记、空态与添加入口；添加改为可取消的底部弹层。新增共享分组表单，详情与添加均包含地址信息、健康测试、独立保存区域；详情额外提供直接选择、已选择禁用态与红色删除入口。添加及保存详情成功后返回列表，失败保留输入与错误；新增地址不自动选择。选择不再额外确认，仍由既有 ViewModel 暂停同步并保留账号；删除改为确认弹窗，成功后返回列表。测试中锁定表单、保存、选择、删除及添加弹层关闭，改动地址后必须重新通过完全相同地址的测试。纯名称修改沿用已有免重测规则。同步开启继续从独立同步设置进入。

验证：Android Debug 与设置测试 APK 构建通过，设置 JVM 单测 15 项通过；设置模块原生 UI 共 9 项通过（账号 2、备份恢复 3、服务器 4），覆盖取消添加、健康测试/失效/失败重试、保存失败保留输入、保存成功关闭、名称修改、直接选择和删除确认。在 360 dp / 1.3 倍字号下再次通过 4 项服务器交互；浅深色列表、添加弹层及详情截图已检查。模拟器密度与字号已恢复，`git diff --check` 通过。

本次未改动 iOS、Go、IDL、数据库或同步协议；15 项单测为现有设置业务测试，新增 4 项 UI 测试使用隔离组件宿主和合成状态，不代表实际服务器网络或实体设备端到端验收。实体手机安装复验留在 TODO。保留工作区既有改动，未提交或发布。

维护者随后明确要求「安装到已连接的安卓手机上」。重新构建当前工作区 Debug APK，核对新旧包签名一致后，保留数据覆盖安装成功；冷启动正常，进程存在，真实手机截图确认总览及原有业务数据显示。安装前后应用 ID、数据目录和首次安装时间一致，安装更新时间已变化；包版本仍为 0.1.2（Build 3），未执行版本发布。尚未取得正式应用关于页的真机截图；本次授权只涉及安卓手机，未安装或操作实体 iPad。

### iOS 设置首页整栏点击

维护者反馈设置每栏仅文字与箭头可点击。核对唯一 OpenDesign 主稿，设置入口已经由整行 button 承载导航，设计无需变更。SwiftUI 首页共享 `settingsRow` 使用纯样式 NavigationLink，但未将 Spacer 与内边距纳入命中范围；现于行布局和 padding 之后增加矩形 contentShape，七个入口共用修复，保持原有布局和导航目的地。

新增原生 UI 回归直接点击每栏中间空白、左上内边距及右下内边距，再检查对应详情与返回。修复前在 iPhone 模拟器真实复现账号栏 `(0.75, 0.5)` 点击不导航；修复后 iPhone / iPad 模拟器各 1 项回归通过（每端 7 栏 × 3 点，共 42 次导航与返回），结果包无失败、无跳过；双端截图已查看，iPad 侧栏布局保留。Xcode 测试构建与 `git diff --check` 通过。仅修改 iOS 点击命中区域，未改动 Android、数据或同步规则；本轮未更新实体设备。

### 构建版本与安装包追溯

2026-10-18：按维护者确认的版本管理方案，Android/iOS 产品版本统一读取根目录 `version.xcconfig`，当前开发版本为 `0.1.3`。本地 `python3 scripts/package.py android|ios` 自动分配开发编号，失败占号，普通 IDE 编译沿用最近编号。Android 使用整数编号；iOS 对同一编号使用满足平台限制的三段格式。编号规则、旧 tag 重建和脚本用法见 [发布准备](../release-readiness.md#版本策略)。

本地开发号与 GitHub Actions 正式号独立；正式号高于开发范围，包含 run 与 attempt，旧运行在存在较新运行时拒绝重试。正式打包要求干净工作区、产品版本与 tag 一致且 tag 指向 HEAD。构建前冻结完整 Git SHA、dirty、源码摘要和 UTC 时间，构建后核对源码未变、实际包内记录与冻结记录一致；Android 额外保存 APK SHA-256。记录与安装包保存在忽略的 `build/packages/`，不包含凭据或源码差异正文。

维护者追加要求：开发包关于页展示「代码」（7 位 SHA，未提交修改附 `-dirty`）与「打包时间」（设备本地时区，`yyyy-MM-dd HH:mm`），正式包隐藏这两行。唯一 OpenDesign 主稿先更新至 v78，再按补充要求精简至 v79，已实际浏览器预览；Android 通过非 debuggable 标志、iOS 通过 Release 编译条件额外保证隐藏，普通手动 Release 编译也不会暴露这两行。版本 / Build 仍读取实际安装包元数据。

验证与边界：

- Python 6 项回归通过：清理 build 不重置计数、staged/unstaged/untracked/ignored 源码识别、冻结后改动拒绝、正式包版本/tag/dirty 门禁、24 次并发分配唯一、CI 重试/下一次运行和 iOS 数字映射顺序。
- 实际打包依次验证 Android 4、5，iOS 6；最终脚本又生成 iOS 7、Android 8，并自动核对包内记录。收尾将计数状态独立到忽略的 `.suirenx-build/`，避免常规 clean 重置编号，再次实际生成 iOS 9、Android 10。iOS app 已保留在对应编号目录，Android APK 与 SHA-256 已保留。普通 IDE 编号同步至最近分配的 10（Xcode 为 `1.0.10`），不回退到初始基线；普通 Xcode build settings 与默认元数据读取已交叉核对。
- Android Debug、测试 APK 与包含标准 lint 的 unsigned Release 构建通过。设置关于页 3 项原生 UI 回归通过，含开发信息显示 / 正式渠道不显示；Gradle 离线 UTP 插件缺缓存，改为在指定模拟器直接运行已构建的同一 instrumentation APK，结果 `OK (3 tests)`。实际 Android Debug 8 在模拟器保留数据覆盖安装，关于页显示真实版本、Build、短 SHA 与分钟精度时间，界面树与截图已核对。
- Android Release 额外使用本机默认调试钥匙签名为仅测试包，在同一专用模拟器保留数据覆盖安装；实际关于页界面树与截图确认仅有版本 / Build，无「代码」「打包时间」。该 APK 不作为正式签名或分发证据。验收后恢复 Debug 8，并关闭本轮启动的无窗口模拟器（不保存快照）。Release 离线构建首次缺少 AGP 对应 lint 依赖，允许官方仓库下载后标准构建通过，未跳过 lint。
- iPhone / iPad 各 1 项 Debug 关于页 UI 通过，浅深色截图已检查；iPhone Release 同一 UI 用例通过，截图确认无「代码」「打包时间」。通用 iOS 模拟器目标和本地打包通过。Swift 核心 21 项执行、20 通过、1 项因缺少隔离 HTTP 环境而跳过；没有改动核心业务或服务端。
- Workflow YAML、Python 语法和 `git diff --check` 通过。新版 GitHub Actions 尚未真正触发，不将编号逻辑单测与本地 unsigned Release 编译称为云端签名发布；iOS 云端签名/Archive/App Store 流程未新增。未更新实体设备、提交源码、创建 tag、发布或部署。

日志、结果包和截图保留于忽略的本地构建目录及临时目录。保留本轮开始时的其它界面修改。

### 归档卖出价格与两端卡片统一

2026-10-18：维护者要求已归档设备可填写卖出价格，有值显示在卡片；随后要求两端卡片以 Android 为准、主要关注日均成本，保留卡片原尺寸，只重排内容。

先读取并更新唯一 `suirenx-asset-ui-redesign / suirenx-asset-redesign.html` 原稿（Version 80/81），实际预览验证输入保存与卡片展示，再实现原生界面。最终顺序为图标/状态、名称、购入价与持有天数、可选卖出价格、主金额日均成本 `/天`。Android 复用原 14 dp 留白，iOS 保留原 minHeight 170 与 14 pt 内边距；没有增加卡片尺寸配置。iPhone/iPad UI 用同一记录填写前后的 frame 验证宽高不变，Android 360 dp 用有值/零元/空值三卡对比高度。零元显示，空值隐藏；恢复归档保留价格，不改购入总额或日均成本算法。其它资产资料仍需先恢复后编辑。iOS 数字键盘附带原生「完成」入口，可先收起浮动键盘再保存。

新增可空整数分 `salePriceCents` / HTTP `sale_price_cents`，贯通本地业务记录、原子 journal、固定批次、同步响应/历史/冲突快照及 JSON v1 备份。Room 追加 3→4 可空列，既有 1→2→3 不变；升级测试覆盖 1/2/3→4，保留归档资产、备注/标签、用品、同步 revision 与固定批次。iOS SQLite 的 JSON 旧记录缺字段解码为空，不改表结构。服务端只追加 `003_asset_sale_price.sql`，校验非负；失败迁移证明列、原记录与迁移历史整体回滚。

跨版本保护：旧客户端不传卖出价时保留服务端现值；新客户端传 JSON null 才清空。含非空卖出价（包括 0）的批次发送前，通过不带凭据的 `/healthz` 检查 `asset_sale_price=true`；旧服务器不支持时不上传，固定批次留存，升级后用原批次和幂等键重试。另防御服务端确认丢失价格的异常响应，拒绝覆盖本机数据。Android 生产网络拦截器也明确排除健康探测凭据，模拟器回归验证实际配置无 Authorization。

验证：Go 全量测试通过（含真实监听 HTTP 边界、卖出价同步/历史及迁移升级回滚）；使用仓库脚本重新生成 Hertz 模型并通过两份 Proto descriptor。Android Debug 构建、资产 35 项与数据 9 项 JVM 测试通过；标准 AndroidJUnitRunner 在 API 36 模拟器执行 25 项数据/升级测试与 1 项卡片显示/尺寸测试通过。Swift 24 项核心测试全部通过、无跳过，含本机临时 Go 服务双端真实 HTTP 的卖出价/零元/清空、旧服务预检不上传。通用 Xcode target 编译通过，iPhone 与 iPad 归档卖出价完整 UI 回归和截图通过；最终数字键盘版本已在 iPhone 再跑同一流程通过。`git diff --check` 通过。

环境区别：沙箱阻止本机 socket/Swift 缓存，改用批准的本机测试执行；Gradle 隔离缓存缺插件，使用已填充默认缓存离线构建。离线 UTP 插件缺失时，直接通过标准 instrumentation runner 执行已构建的测试 APK。首次未签名 iOS UI 包缺 Keychain entitlement，改用项目既有模拟器临时签名后解决。iPad 浮动键盘下的 AX 判定问题通过原生键盘「完成」入口复验，不改凭据安全规则或实体设备。

本轮未发布、未更新实体设备、未部署生产服务。原安装库与生产库数据未写入验收记录。生产服务需先部署支持能力声明与 003 迁移的新版本再同步卖出价；本机填写/备份可独立使用。截图与本机测试日志保留在忽略目录 `.suirenx-build/verification/2026-10-18-sale-price/`，包含 Android、iPhone、iPad 卡片和 iPad 输入截图。

### v0.1.3 发布前 review 与范围冻结

2026-10-18：维护者明确授权发布 `v0.1.3`，包含原生 iOS/iPadOS 源码、Android/iOS 界面调整、共享构建追溯和归档卖出价格；GitHub 分发 Android 签名 APK，iOS 继续本机签名安装。本轮 review 检查本地业务写入/journal 原子性、Room 3→4 与服务端 003 迁移、缺字段/null/零元、旧客户端保值、固定批次预检与响应确认、备份兼容和构建身份冻结，未发现新增阻塞问题。旧服务器会阻塞整个含价批次及此客户端后续同步，这是现有兼容保护行为，已补入发布门禁。

提交前 Go 全量非缓存测试通过，构建编号 6 项 Python 测试通过，GitHub release Environment 与四项签名 secret 名称已重新核验（不读取 secret 值）。当前分支相对远端 main 为 ahead 2 / behind 0，无现有本版 PR。最终提交门禁、实体设备升级、生产部署与正式签名产物仍需后续执行，不以既有模拟器或历史发布记录替代。

### v0.1.3 正式发布与配套部署

2026-10-18：维护者授权完整发布链。PR [#8](https://github.com/moyin1004/SuirenX/pull/8) squash 合并到 main，tag `v0.1.3` 固定在 `aa02e7109e8364161bd78bd5715b0120c849dc57`；与发布候选 `40a754a` 全部文件树一致。共享产品版本为 `0.1.3`。GitHub 分发 Android 签名 APK，iOS/iPadOS 原生源码随版本交付，本次未增加公开 IPA、TestFlight 或 App Store 分发。

最终门禁：Go 全量非缓存测试、构建编号 6 项 Python 测试、固定 hz 重生成且无差异、两份 Proto descriptor、Swift 24 项核心测试全部通过（含隔离真实 Go HTTP，无跳过）。Android 64 项 JVM 测试、Debug/Release 构建（标准 lint）、46 项数据/升级、16 项资产 UI 和 10 项设置 UI 通过。通用 iOS 模拟器 Release 编译、设备架构 Personal Team 签名编译通过；iPhone 的卖出价/关于页及独立设置整行复验、iPad 三项 UI 全部通过并核对截图。首轮 Android 系统返回事件与 iPhone 连续导航曾出现一次未复现的自动化失败；分别整组/隔离重跑通过，没有修改产品行为绕过测试。本地编号更新与 iOS 并行构建曾触发版本一致性保护，固定编号后顺序通过，未交付失败构建。

实体设备：Android 覆盖前比较 Debug 证书一致，更新至 `0.1.3 / 11`，Room 3→4 后已有资产/用品的每个旧字段均一致、完整性为 ok；只备份本地业务数据库，没有复制 auth.xml 或修改业务记录。真机关于页截图核对实际版本、Build、代码和时间。实体 iPad 在维护者明确授权并解锁后，从 `0.1.3 / 1` 更新到 `0.1.3 / 1.0.11`，签名、安装、启动与原有资产/侧栏截图通过。个人手机保留 Debug 签名与数据，没有卸载改签；正式签名升级在独立临时 AVD 验证。

服务端：从不可变 tag 导出纯源码，Linux 原生 CGO 编译及 Go 全量非缓存测试通过；隔离 fresh HTTP 验证卖出价、零元、null 清空、旧客户端省略保值、幂等、负数拒绝和三份迁移。生产升级前验证旧二进制在恢复副本启动、备份恢复完整性、新版迁移 003 保留副本业务数据；切换前保存受限 binary/database 备份。上线后运行进程哈希与构建一致，迁移 001/002 校验不变并追加 003，loopback/外部 HTTPS 的卖出价能力与嵌入 JS/CSS 摘要匹配。部署前后原有业务数据摘要一致，没有生产验收写入；凭据和代理配置未改变。旧二进制不能读取迁移 003，回退需配套数据库并保护迁移后现场；本次未触发回滚。临时源码和隔离数据已清理，回滚备份保留；具体运维信息仅存忽略的本机记录。

首次云端构建完成编译/lint 后，旧工具因 Release 资源路径优化而拒绝产物校验，尚未签名/上传。真实 APK 复现后，主分支仅修复打包工具和 workflow，9 项工具测试及真实优化 APK 正确/错误身份验证通过。工作流从自身不可变提交在仓库外执行新工具，编译仍使用干净的 `v0.1.3` tag；工具/源码版本单独记录，未移动 tag 或更换已部署的服务端代码。失败构建号不回收。

正式产物：Actions [39125052685](https://github.com/moyin1004/SuirenX/actions/runs/39125052685) 成功生成 Android `0.1.3 / 1000601`；独立检查包名、非 debuggable、v2/v3 签名、zipalign、Fluent Emoji 许可、包内构建元数据/干净源码指纹与 tag 一致，证书与上一正式版连续。APK SHA-256 为 `6e18dc70f36e362424a5096ecd03c1eae9303116ff9c4e917f3ad5f0b1c691c3`。隔离设备先安装 v0.1.2 并保存合成资产，再使用本次正式 APK 覆盖安装；UID/初次安装时间及探针名称/金额保留，归档卖出价保存与卡片显示通过，正式关于页隐藏代码/打包时间。APK、SHA-256、证书摘要和构建 JSON 上传 [Release](https://github.com/moyin1004/SuirenX/releases/tag/v0.1.3) 后重新下载比对一致，再设为 Latest。

剩余边界：实体 iPhone、个人实体设备卖出价完整编辑流程、Android 服务器地址完整真机交互、iPad 实体旋转/分屏/动态字号与长期后台/低内存，以及既有 Web 补验继续留在 TODO。没有把编译、安装或模拟器结果泛化为这些验证。证据与原始截图保存在忽略的本机发布验证目录。


### Web 版本文案接入统一来源

2026-10-19：发布后发现 Web 页头仍将 `0.1.2` 写死在 JavaScript，线上服务虽已升级，显示文案却没有跟随。移除独立版本常量，根 Go 元数据模块在编译时嵌入与 Android/iOS 共用的 `version.xcconfig`，API 通过本地模块依赖读取 `MARKETING_VERSION`，在首页 HTML 中渲染版本元数据，Web 页头使用该值。后续只改共享产品版本并重新构建部署；普通 `go build` 同样生效，不依赖额外生成步骤、运行目录或运行时配置文件。原有布局和版本文案格式保持一致。

验证：根版本解析测试、服务端全量非缓存测试、9 项构建身份 Python 测试通过。本机隔离数据库启动新二进制后，真实浏览器登录及截图确认 `Web 0.1.3`；另在临时源码中仅将 `MARKETING_VERSION` 改为 `0.1.4`，使用普通 Go 构建后，HTTP 首页自动提供 `0.1.4` 元数据，证明构建缓存不会沿用旧版本。无生产验收数据写入，仓库产品版本仍为 `0.1.3`。源码归档说明已包含根 Go 元数据文件，避免仅复制 API 子目录导致构建缺依赖。

同日按维护者“提交、部署”的授权，修复提交为 `89c32a9d3c94d3a642463d08fd9c6b8273955223` 并推送 main。从该固定提交归档源码，在目标 Linux 主机启用 CGO 编译，根元数据模块和 API 全量非缓存测试、隔离 fresh HTTP 的版本元数据/卖出价格/幂等验证通过。旧二进制和新二进制分别在生产数据库副本启动，副本的完整性、schema 和全部数据摘要保持一致。

生产切换前保存受限二进制与一致性数据库备份，并验证备份恢复完整性。上线后 Supervisor 为 RUNNING，运行进程与新产物摘要一致；本机独立请求外部 HTTPS，首页 `suirenx-version` 为 `0.1.3`，JS/CSS 与固定源码一致，健康能力响应成功、匿名审计访问仍为 401。生产迁移保持 001/002/003，schema 与全部表数据摘要未改变，没有生产验收写入，凭据和代理配置未变。部署失败时可仅恢复旧二进制并保留数据库写入，本次未触发回退。新二进制 SHA-256 为 `acdb758c81ecf1eaa87267194d28b543e5f5df6355755bab8385471620ef15fb`。已发布的 v0.1.3 tag 和 Android 附件保持不变；这次服务端修复独立追溯到上述提交。具体备份路径和受限运维回执仅保存在忽略的本机记录。
## 2026-10-23：音箱图标修正（未发布）

将资产音箱图标由高音量喇叭替换为项目原创的圆角立体音箱，使用深蓝箱体、暖色低音单元与独立高音单元。先更新唯一 OpenDesign 原稿 `suirenx-asset-ui-redesign/suirenx-asset-redesign.html`（Version 86）及 `assets/suiren/speaker.svg`，在浏览器验证图标选择、确定后表单回显，再同步 Android VectorDrawable 和 iOS SVG Asset Catalog。稳定 `speaker` 标识、名称、分类及 45 个图标目录保持不变，既有资产无需迁移；移除两端不再使用的喇叭 PNG。

验证：Android Debug 构建、iOS 通用目标模拟器构建、Android 中英文资源检查通过；两端音箱的 14 条路径、填充、透明度、渐变逐项一致，编译后的 iOS Asset Catalog 包含 `suiren_speaker`。原稿选择器与表单预览正常。当前没有连接的 Android 模拟器/设备，未安装到实体设备；构建与原稿预览不代表真机验收。版本保持 v0.1.4，没有发布或部署。

## 2026-10-23：同步设置精修（未发布）

先更新同一 OpenDesign 主原稿至 Version 88 并在浏览器验证：状态卡片显示所选服务器的名称与地址，不提供服务器详情跳转；移除重复的上次成功信息、收紧留白，并把“立即同步”移入卡片。下方只保留冲突与暂停操作。上次成功、待发送、待处理冲突采用统一尺寸；同步中的停止请求与失败重试仍在卡片内调用原有操作。

Android 以真实 `activeUrl` 和已保存名称只读显示服务器，未选择时使用已有本地化空态；三项统计按内容计算共同高度，数值预留两行，避免日期换行造成单项高出。iOS 同步显示服务器名称/地址并收紧状态卡片，保留原生纵向指标与原有卡片内同步按钮。没有改动认证、目标选择、同步开启或批次逻辑。

验证：Android Debug、专项测试 APK 和 iOS 通用目标模拟器构建通过；574 项 Android 中英文资源检查及 `git diff --check` 通过。`SyncSettingsScreenTest` 的两项测试在英文、简体中文模拟器分别通过，覆盖时间换行、320 dp 宽度下 1.0 / 1.3 / 2.0 字号的三项等高、服务器无点击动作、同步/停止/重试回调及按钮归属状态卡片。已查看中英文原生截图。Gradle 测试宿主的一项 UTP 依赖无离线缓存，故使用已编译测试 APK 直接调用 AndroidJUnitRunner，实际测试结果均为 `OK (2 tests)`。iOS 本轮证据为编译，未新增 iOS 运行时验收；未安装实体设备、未发布或部署，产品版本仍为 v0.1.4。

## 2026-10-23：移除总览与资产页常驻刷新（未发布）

两个 Android 页头按钮调用的是本机列表重读及同步状态读取，不会执行服务器同步；资产和用品 ViewModel 已在初始化、业务变更通知及同步数据变更时重新加载。按维护者要求移除总览及资产页右上角刷新，保留原有自动更新和资产失败态“重试读取”。总览失败态新增内容区“重试读取”按钮，调用原先的两类数据重读回调，并同步修正中英文文案，避免继续指向不存在的页头按钮。iOS 原本没有这两个右上角按钮，现有下拉刷新保留。

先更新唯一 OpenDesign 原稿至 Version 89，核对总览/资产正常页无常驻刷新，并统一资产失败态为“重试读取”。Android Debug 与测试 APK 构建、574 项中英文资源检查及 `git diff --check` 通过。隔离模拟器中 `OverviewScreenTest.retryRemainsAvailableOnlyWhenDataCannotLoad` 和既有 `AssetsScreenTest.localReadFailureOffersRetryCallback` 分别通过，确认常驻入口移除后错误重试仍调用正确回调。没有新增版本、安装到实体设备或发布部署。

## 2026-10-26：细节修正覆盖安装实体 Android

维护者授权更新手机。通过 `scripts/package.py android` 为 `codex/fix-details` 当前工作区生成本地 Debug 包，版本保持 `0.1.4`，Build 从 13 增至 14。固定的打包记录和 APK 内嵌身份一致，签名独立验证通过，证书与手机已装 Debug 包相同；未切换签名、未卸载、未发布新版本。

升级前停止应用，在受限临时目录保存本机业务数据库及原 APK，不导出认证凭据。使用定向 `adb install -r` 覆盖安装，结果 `Success`。启动前核验 UID、首次安装时间与数据目录保持原值，全部本机表的记录数及内容摘要一致，SQLite integrity 为 `ok`。随后冷启动返回 `Status: ok`，进程与前台 Activity 均确认为当前应用。详细备份和设备证据保存在本机受限目录，不提交个人数据。

本次完成交付、数据连续性及启动检查；同步设置和图标的完整实体交互未在此轮重新执行，保留此前模拟器回归边界。没有操作 iPhone/iPad，也没有发布或部署。


## 2026-11-13：v0.1.5 首页、分组统计与工具开关

从 `main` 创建 `codex/v0.1.5`，保留开始时已有的需求文档修改。通过 OpenDesign 文件编辑更新既有唯一 `suirenx-asset-ui-redesign/suirenx-asset-redesign.html` 至 Version 94；实际浏览器核对首页仅服役中金额、卡片展示开关、隐藏后入口仍可达及设置独立启用开关。原稿旧存储读取补上异常处理，以兼容内嵌预览。

Android/iOS 首页资产集合统一为未归档且服役中；资产页在当前分组、标签及搜索的可见集合内累加单条日均成本，退役和归档沿用单条既有计算值。首页卡片展示与工具启用独立保存到设备显示偏好，默认均为开启，关闭工具隐藏工具页和首页使用入口，并拦截已恢复的用品路由。重新启用不覆盖原卡片选择，不删除或修改业务记录、同步元数据与 JSON 备份。当前可控制的已有工具是用品期限；不增加工具类别。Web 没有对应工具设置页，本轮仅同步首页名称和未归档服役中金额、数量、日均成本。

共享版本改为 `0.1.5`，未消耗正式分发编号，未提交、推送、发布或部署，未向个人设备安装。

验证：

- Android Debug 与界面测试包构建通过；35 项资产单测通过（含退役/归档/全部/标签/空集合及首页独立统计）。隔离 `medium_phone` 模拟器 `OverviewScreenTest` 3 项和 `ToolPreferencesNavigationTest` 1 项通过，覆盖隐藏/恢复、停用/重新启用、真实设置与工具页入口、Activity 重建及偏好重新读取。
- Swift 核心测试 31 项中 30 项通过、1 项跳过；通用 iOS Simulator 目标编译通过。新增开关持久化 UI 回归已编译，但模拟器启动测试运行器失败（Mach error -308，server died），不视为交互验收通过。
- 根模块与 API 模块 Go 全量测试通过；Web 7 项测试通过（含首页排除退役/归档）；581 项 Android 双语资源检查及 `git diff --check` 通过。
- Protobuf 未变更；本机缺少验证命令引用的 `hz@v0.9.7/protobuf/api/api.proto`，描述符检查未通过执行前置条件，没有替代或改写生成代码。

剩余：iPhone/iPad 运行交互、新控件双语/窄屏/大字号视觉检查、个人设备保留数据升级及发布，继续列于当前待办。


### 同日补查：本机 iOS 模拟器

本机使用 Xcode 27.2，已有 iOS 26.5 / 27.1 运行时。单独启动原 iPhone 17 Pro（iOS 26.5），等待系统迁移和桌面就绪后，以 `-parallel-testing-enabled NO` 复跑 `testToolPreferencesKeepHomeChoiceAcrossRelaunch`：1 项通过，覆盖停用、应用重启、重新启用及保留首页卡片选择。测试结果为 `/tmp/suirenx-v015-xcode/Logs/Test/Test-SuirenX-2026.11.13_14-30-43-+0800.xcresult`，已导出并核对首页恢复截图。此次未改应用代码、未清空模拟器数据、未重启系统服务。原 Mach -308 未复现；尚不能区分启动时序、测试并行或临时系统状态的影响，不认定为 Xcode/运行时不兼容。

随后原 iPad Pro 13-inch（M5，iOS 26.5）约 1 分 56 秒完成系统迁移和启动；同一串行 UI 回归 1 项通过（36.1 秒），结果为 `/tmp/suirenx-v015-xcode/Logs/Test/Test-SuirenX-2026.11.13_14-34-08-+0800.xcresult`。至此 iPhone/iPad 新开关默认布局下的运行回归均已补齐；双语、窄屏、大字号及个人实体设备补验继续保留。检查结束两台 iOS 模拟器保持启动，Android 模拟器未再启动。

### 同日调整：工具设置统一为导航入口和选项

维护者指出设置首页直接插入两个 checkbox 破坏一致性，并要求以后可容纳更多工具。最新方案替代前述布尔开关布局：先更新唯一 OpenDesign 主稿至 Version 96，实际预览确认「工具设置」复用现有图标、标题、说明、箭头的整行导航样式；进入后按工具分组，以「首页展示」「仅工具页」「停用」三个互斥选项表达使用方式。首页不再放卡片控制按钮或设置项。Android 复用现有 SettingsHomeLink / Choice，iOS 复用设置导航行及原生选择行。

两端以稳定工具标识保存模式字符串，当前目录只包含用品期限；后续工具沿用目录及每项模式的设置列表，不预造工具条目。旧的启用/展示布尔值仅作兼容读取，映射为相同可见效果，新选择保存为模式。停用不删除业务数据，重新启用时明确选择首页展示或仅工具页；不更改账号、同步和业务备份。

本轮 Android Debug/测试包构建、5 项隔离模拟器 UI 回归通过，覆盖旧偏好兼容、三种选项、页面重建及首页无控制项；iPhone/iPad 各 1 项设置导航和应用重启回归通过，真实选项页截图已核对。iPhone 结果为 `/tmp/suirenx-v015-xcode/Logs/Test/Test-SuirenX-2026.11.13_16-06-30-+0800.xcresult`，iPad 为 `/tmp/suirenx-v015-xcode/Logs/Test/Test-SuirenX-2026.11.13_16-07-42-+0800.xcresult`。590 项双语资源检查和 git diff --check 通过。双语、窄屏/大字号及实体设备完整验收继续保留。

### 2026-11-28：个人 Android 手机覆盖安装

维护者要求安装本轮新版。使用 scripts/package.py android 冻结身份并生成 v0.1.5 / Build 15 开发包，构建与包身份验证通过。确认与手机原 v0.1.4 / Build 14 使用相同 Debug 签名后原位覆盖安装，没有卸载或清空数据。安装前保存本地数据库安全快照（不含登录凭证）；安装前后 25 条资产、2 条用品、32 条同步记录及 1 条同步会话逐项摘要一致。新版冷启动返回成功，实际版本和进程已核对。本次为未提交开发版本的个人设备试用，未发布、推送或部署，未向业务记录写入验收数据。

## 2026-12-13：配置同步服务端与 Web 管理（未发布）

按维护者要求，没有新建独立服务：通用配置同步协议落在现有 `services/api`，由 `CONFIG_SYNC_ADMIN_TOKEN` 启用，和产品 API 共用一个 Hertz 进程和 SQLite 数据库。新增 `004_config_sync.sql`（空间、head、版本、blob、设备、一次性配对码），保持编号迁移、checksum 校验和事务回滚；设备 token 与配对码只存 SHA-256，配对按码散列和真实对端地址限流。客户端仍是 `tools/dsh-plugins/config-sync`，服务端把 space 当作不透明租户，协议不出现 DSH 或具体应用名。

现有 Web 增加超管 `#configsync` 页：空间列表、head 文件下载、设备撤销、一次性配对码、最近版本与空间删除；中英文资源同步补齐。创建空间时 token 只展示一次，之后只存在散列；所有管理写操作进入现有管理员审计日志。管理接口在 `/api/v1/admin/config-sync/*`，只接受超级管理员 JWT，不暴露 token 散列。

验证：`cd services/api && go test ./...` 覆盖协议/合并/授权/迁移升级与回滚、管理接口集成；`node --test` 通过 20 项插件测试和 Web 本地化测试；CLI 对真实服务端完成两台机器的 `init`、`push`、`pair`、`pull`、`push`、`pull`、`logout` 闭环。无头 Chrome 实测创建、查看、文件下载入口、配对码、撤销、删除和中英文切换，表格在 756 px 视口无横向溢出。插件已安装进 desktop profile：`config_sync` 工具注册，插件页图标、标题、详情文档正常，`pairing-code` 与 `paste-token` 授权 flow 均对真实服务端提交 grant。

2026-12-13 晚些时候已部署到正式主机 `txsvr`：先在数据库副本上启动新二进制，确认迁移 004、`/v2/whoami` 与 Web 资源后，备份生产二进制、环境和 SQLite，再切换 Supervisor 进程；生产库 integrity 为 `ok`，外部 HTTPS 健康、`/v2/whoami`、管理能力接口和 Web 资源均通过，回滚备份保留。部署未改产品版本，仍为 v0.1.4。

随后为 DSH 插件补上 `Plugins -> 配置同步` 详情页内嵌的配置区：服务器地址与空间是 volatile 设置，保存后立即生效；页面通过同源 Host 路由完成状态读取、配对码兑换和退出配对，不返回 token。修复了空间名直接拼进 credential record id 时含下划线被 Host 拒绝的问题（改为小写 slug + 短摘要），配置页因此可以直接保存并进入配对。配置页、Host 路由、服务端守卫和真实服务端配对/退出均验证通过；插件版本提升到 0.2.1。

插件详情页又补上 **立即拉取/立即推送** 与 **定时同步** 设置（关闭/每分钟/每小时/每天）；定时任务复用 push 的双向合并，在已有同步运行时跳过，失败只写日志。Web 管理页设备表增加“删除”，与“撤销”分开：撤销保留记录并立即失效 token，删除同时清理设备记录，两者都写入管理员审计。服务端管理接口、Go 测试、插件 21 项测试和 Web 本地化测试通过；插件版本提升到 0.3.0。

2026-12-13 再次部署到 `txsvr`：数据库和旧二进制先备份，随后在新二进制上用生产库副本验证健康、Web 资源和 `?purge=true` 设备删除接口，再切换 Supervisor。正式环境实测创建设备、删除设备（`204`、设备列表归零）并清理测试空间；外部 HTTPS 健康与 Web 资源正常，生产服务保持运行。

未完成：OpenDesign 原稿未先更新（本轮无 OpenDesign 连接），属“先实现后补设计”；Obsidian/iTerm2 adapter 仍未在真实配置上验证。

### 2026-12-13：v0.1.5 提交与配置同步分支合并

维护者要求提交本轮实现并合并 `feat/dsh-plugins-config-sync`。v0.1.5 实现先以 `a5f4993` 提交（首页仅服役中、资产页按当前分组累加日均成本、设置页「工具设置」三种使用方式、共享版本 `0.1.5`），再以 `d852c31` 合并配置同步分支。合并仅在 `docs/history/roadmap-execution.md` 产生冲突：两端都在文件末尾追加记录，按时间顺序保留 v0.1.5 与配置同步两节，无代码冲突。

合并后验证：根模块与 `services/api` 全量 Go 测试通过（含 `internal/configsync` 的 domain/service/transport 及 004 迁移升级、回滚和管理接口）；Web 本地化 7 项通过（含首页排除退役/归档）；Android 590 项双语资源检查与 `git diff --check` 通过；Android Debug 构建、`assets`/`core:ui` 单测及 Swift 核心 31 项（1 项集成跳过）均通过。未推送、发布或部署，未重新安装个人设备。

### 2026-12-13：Web 管理页删除 head 文件并部署 txsvr

`#configsync` 空间详情此前只能下载 head 文件，无法清掉旧空间里与机器相关的残留。新增 `DELETE /api/v1/admin/config-sync/file?space=&path=`（仅超级管理员）：校验相对 POSIX 路径，把目标从 head 的 entries 移到 tombstones 并发布新版本，blob 与历史版本保留；重复删除返回 404、非法路径 400，并写入 `CONFIG_SYNC_FILE_DELETED` 审计。Web 文件表增加“删除”按钮与中英文确认文案；服务层、管理端点与本地化测试补齐，`go test ./...` 全绿。

同日按维护者要求部署到 `txsvr`：从提交 `399101d` 用 `git archive` 归档源码（根 `go.mod`/`version.go`/`version.xcconfig` 与 `services/api`），主机 Go 1.26.8 + CGO 构建并通过全量测试。切换前在隔离端口 18088 用生产库副本验证：健康、页头 `0.1.5`、`/web/app.js` 哈希与归档一致、超管登录、对 `dsh/desktop` 副本删除 `package.json` 返回 200 且 entries/tombstones/head 正确、删除缺失文件 404。备份 `backups/pre-head-delete-file-20261213T125427Z/`：旧二进制 `baccb93f…`、环境文件、532480 字节 SQLite；新二进制 `6b2b44ef…`。同时用本次源码重建并替换了停留在旧迁移版本的 `suirenx-admin-rotate`（`0b203010…`），旧工具对 004 库会拒绝启动。

首次切换脚本在 `supervisorctl stop` 之后因状态查询返回非零被 `set -e` 中断，服务停止约 90 秒；随后补齐数据库备份、安装新二进制并启动。外部 HTTPS 复验：`/healthz` 200、页头 `0.1.5`、`/web/app.js` 与源码哈希一致、`DELETE /api/v1/admin/config-sync/file` 无会话 401、`/v2/whoami` 401。本轮无新迁移，生产库未写入验收数据；回滚只需恢复备份目录中的二进制与 SQLite。

### 2026-12-14：v0.1.5 正式发布

维护者要求更新配置同步插件、squash 合并 `codex/v0.1.5` 到 main、发布 v0.1.5，并清理除 main 外的分支。

- 配置同步插件 0.7.6（`e2001e2`）：official bundle 升级改为 `removeBundle` → `installBundle` 精确版本并在失败时恢复旧版本，不再走只接受第三方包的 `updateBundle`；`tools/dsh-plugins/index.json` 重钉到 0.7.6（`ad88c0e`），`build-index.mjs --check` 通过，44 项插件测试通过。
- `codex/v0.1.5` 已 squash 合并到 main，提交 `bb13955d6dc10e0262cd666234357f96490b031a`；annotated tag `v0.1.5` 指向该提交，GitHub Release 已发布。
- [Release APK 运行](https://github.com/moyin1004/SuirenX/actions/runs/49303967359) 成功，产物 `0.1.5 / Build 1000801`，commit `bb13955…`、dirty false、tag `v0.1.5`，签名证书 SHA-256 与 v0.1.4 一致。
- Release 附件：app-release-signed.apk、app-release-signed.apk.sha256、app-release-signature.txt、suirenx-build.json、suirenx-release-tooling.json。重新下载后 SHA-256 为 `1fbc0dde13f08f67d15c34439c2b4be2fa23b37ad898ce75ed492c4cc1febb7e`，与附件一致。
- 已删除远端与本地分支 `codex/v0.1.3`、`codex/v0.1.4`、`codex/v0.1.5`、`feat/dsh-plugins-config-sync`、`feat/v0.1.2`，仅保留 main。

## 2026-12-21：配置同步插件 0.8.0 发布

维护者要求提交并发布加密 API 密钥同步能力。功能提交 `ee772fb94c94eee39085ca57da5840188f3c2050` 已推送到 main，插件版本为 0.8.0：默认关闭，仅同步 DSH 凭据库中的 `refs` 与 `kind: api-key` 记录；口令经 scrypt 派生后在本机用 AES-256-GCM 加密，服务器只保存 `.config-sync/keys.json` 密文，普通配置同步按 passthrough 保留该文件。新增插件页解锁/推送/拉取/冲突处理、`keys_*` 工具动作、CLI `keys-*` 命令与本地凭据文件备份，OAuth grant、设备会话和 `.env` 不进入同步。

发布门禁复跑 55 项插件测试、修改文件语法检查与 `git diff --check` 均通过。`tools/dsh-plugins/index.json` 已按实现提交重钉到 0.8.0，并通过 `node tools/dsh-plugins/scripts/build-index.mjs --check`。本次不改变产品版本、不创建产品 tag，也不部署服务端。

## 2026-12-27：配置同步后端清理旧版本

配置同步后端每次成功提交时，在写入新 head 的同一 SQLite 事务内只保留该空间最近 30 个 revision（始终显式保留 head），更早的版本记录被删除，读取已清理的 revision 返回 404。管理页原本只展示最近 30 个版本，现在提示更早版本会在提交时自动清理；存量旧记录在该空间下一次成功提交时被裁剪。Blob 仍按内容寻址跨空间共享，不随版本历史清理。新增服务测试覆盖 30 条边界与空间隔离；`go test ./...` 在 `services/api` 与根模块均通过，JS 语法检查与 `git diff --check` 通过。

## 2026-12-27：配置同步 Blob 垃圾回收

在版本裁剪之后增加事务内 Blob 垃圾回收：成功提交和删除空间时扫描所有空间仍保留 revision 的 entries 引用，删除 `created_at` 早于 30 天前且没有任何引用的 blob。被任一保留版本引用的 blob 无条件保留；最近 30 天内上传但尚未提交或已无引用的 blob 也不会删除。PUT 与 inline 重新上传同一 hash 会刷新 `created_at`，避免宽限期内被误回收。由于使用复用 `_txlock=immediate` 的 SQLite 写事务，引用快照与删除原子执行；除成功写操作外，服务启动时也运行一次并在之后每日运行同一回收逻辑，避免空闲部署永久保留过期垃圾。协议、部署说明、管理页中英文提示和 TODO 已同步更新；新增服务测试覆盖过期未引用、跨空间/30 天内保留、失败提交不回收、版本裁剪后回收、删除空间回收、PUT/inline 重新上传刷新保留期以及无写操作时的独立回收入口。

2026-12-27 部署：提交 `939017f` 已推送到 `origin/main`。在正式主机 `txsvr` 上从该提交源码构建，先备份二进制、`.env`、Supervisor 配置和 SQLite 到 `/home/ubuntu/data/suirenx/backups/pre-blob-gc-20261227T044520Z`，并在生产库副本上预验健康、Web 资源与数据库完整性后切换 Supervisor。部署后本地和外部 HTTPS `/healthz` 正常，管理 token 的 `/v2/whoami` 返回 200，外部中英文 Web 资源均含新的 30 天回收提示；数据库 integrity 为 `ok`，迁移仍为 004。

## 2026-12-27：配置同步插件深色模式主按钮修复

DSH 深色主题的 `--dsw-alias-brand-primary` 是浅色填充，但插件主按钮把文字色硬编码为 `#fff`，导致保存、立即推送、配对等主按钮呈现白底白字。插件版本升至 0.9.1：主按钮边框与背景改用官方按钮 token `--dsw-alias-button-primary-fill`，文字改用随主题反转的 `--dsw-alias-label-primary-foreground`；浅色模式保持白字深底，深色模式改为深字浅底。客户端样式回归测试禁止硬编码十六进制/RGB/HSL 颜色，并锁定主按钮语义 token；66 项插件测试通过。修复提交 `ae36921fdd2d8d7bb51a4b756bab1462c53b6839` 已推送 `origin/main`，插件市场索引已重钉到 0.9.1。desktop profile 中按旧提交安装的 0.9.0 尚未替换，真实页面浅/深色视觉与交互态复验待重新安装后完成。
