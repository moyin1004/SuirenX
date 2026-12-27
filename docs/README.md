# 文档导航

当前正式版本为 **[v0.1.5](https://github.com/moyin1004/SuirenX/releases/tag/v0.1.5)**，包含首页与分组统计调整、工具使用方式，以及通用配置同步 `/v2`、超管管理页和 DSH 配置同步插件（含加密 API 密钥同步）。范围见 [版本规划](prd/roadmap.md)，执行证据见 [发布记录](history/roadmap-execution.md#2026-12-14v015-正式发布)，验证边界见 [TODO](TODO.md)。英文 README 见 [README.en.md](../README.en.md)。Android 提醒及既有实体设备/后台可靠性补验继续追踪。

## 当前工作与技术规则

- [TODO](TODO.md)：只记录未完成事项，按版本安排。
- [发布准备](release-readiness.md)：签名、验证、隐私与分发操作。
- [架构](architecture.md)、[数据与同步](data-sync.md)、[数据库迁移](database-migrations.md)：持续有效的工程规则。
- [Web 部署](web-deployment.md)：超管环境变量、token、日志脱敏、SQLite 备份和发布验收边界。

## 产品需求：prd

- [v0.1.0 范围](prd/v0.1.0.md)
- [v0.1.1 范围](prd/v0.1.1.md)
- [版本规划](prd/roadmap.md)
- [下一版本的到期提醒规格](prd/reminders-spec.md)

## 历史参考：history

- [执行与验收记录](history/roadmap-execution.md)：已执行工作、测试结果及当时的阻塞；不作为当前任务清单。
- [平台与存储评估](history/platform-and-storage-evaluation.md)：已完成的候选技术评估与重新评估条件。

需求进入 `prd/`，已完成且需要回看的实施与决策证据进入 `history/`；无复用价值的重复描述和过时任务清单直接删除。历史记录中的未验收边界必须保留，当前是否待办以 TODO 为准。
