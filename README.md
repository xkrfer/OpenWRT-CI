# Netcore N60 Pro OpenWrt CI

本仓库仅用于构建磊科 Netcore N60 Pro 固件，不包含其他设备的构建配置。

## 构建信息

- 设备：Netcore N60 Pro
- 平台：MediaTek Filogic / MT7986A
- 上游源码：<https://github.com/VIKINGYFY/immortalwrt.git>
- 上游分支：`owrt`
- 固件配置：[`Config/N60-PRO.txt`](Config/N60-PRO.txt)
- 编译工作流：[`N60-PRO.yml`](.github/workflows/N60-PRO.yml)

## 自动构建

GitHub Actions 每 3 天北京时间 05:15 检查上游分支的最新提交：

- 上游提交发生变化时，并行构建并在同一个 Release 中发布 Nikki、HomeProxy、dae 三种 N60 Pro 固件；
- 上游提交没有变化时，跳过编译并刷新共享工具链及三种固件各自的编译缓存，避免缓存因长期未访问而失效；
- 单个固件构建失败不会导致整个任务失败，其余成功固件仍会发布；只有三种固件全部失败时任务才会失败并等待下次重试；
- Release 清理任务每周一北京时间 05:00 运行，并保留最近 3 个 N60 Pro 固件版本；
- 构建日志清理任务每周一北京时间 05:05 运行，清理已完成的 Actions 运行记录。

也可以在 Actions 页面手动运行 `N60-PRO`。默认启用 `FORCE`，可在上游没有变化时强制重新构建；启用 `TEST` 时只生成 Nikki、HomeProxy、dae 三份最终配置文件，不编译固件。

## 237 高功率 + Nikki 精简版（原版 128MB NAND）

独立工作流 [`N60-PRO-237-NIKKI`](.github/workflows/N60-PRO-237-NIKKI.yml)（原 `N60-PRO-237-DAED`），在 Actions 页面手动运行；勾选 `TEST` 只生成并检查配置。

- 源码：`padavanonly/immortalwrt-mt798x-24.10`，分支 `openwrt-24.10-6.6`。
- 配置：[`Config/N60-PRO-237-NIKKI.txt`](Config/N60-PRO-237-NIKKI.txt)。无线参数从上游 `mt7975-ipailna-high-power_dae.config` 提取，使用 N60 Pro 原有设备树与分区定义。
- 功能：基础路由、LuCI、MTK 高功率无线配置、Nikki 和 Mihomo；不带 dae/daed、iStore、Docker 或其他代理应用。保留闭源无线驱动依赖的 HNAT/WARP 模块。
- 使用 `nikkinikki-org/OpenWrt-nikki` 的 `main` feed，并记录实际提交；在 `make defconfig` 后检查目标设备、驱动、Nikki/Mihomo 及禁止包，构建后再次核对 manifest。镜像超过保守的 96MiB 预算会失败，该限制不代表实际分区可用容量。
- 成功产物位于 Actions 的 `N60-PRO-237-NIKKI-firmware-*` artifact，并自动发布为 `N60-PRO-237-NIKKI-运行ID-尝试次数` Release，包含镜像、校验和、manifest、最终配置及源码/feeds 提交记录；`TEST` 模式不发布 Release。缓存使用独立的下载包及 ccache 命名空间。
- 默认主题为 [`xkrfer/luci-theme-maofan`](https://github.com/xkrfer/luci-theme-maofan) 的 Maofan，跟随 `main` 并记录实际提交，首次启动自动启用。本工作流使用上游默认网络设置；首次通过有线连接配置管理密码与无线网络。

这是待云编译和实机验证的构建配置。目标为 512MB RAM / 128MB NAND 原版；刷写前仍需确认当前 U-Boot 与源码分区布局匹配。不要将其他工作流生成的 `.itb` 与此处的 `.bin` 镜像互换使用。源码和 feeds 跟随分支更新，每次记录实际提交，但未锁定全部版本。

## 237 高功率 + dae + doona（个人 fork）

独立工作流 [`N60-PRO-237-DAE-DOONA`](.github/workflows/N60-PRO-237-DAE-DOONA.yml) 在 Actions 页面手动运行。`TEST` 只生成并检查固件配置，不编译应用，也不验证运行时 API。

- 每次拉取 [`xkrfer/dae`](https://github.com/xkrfer/dae) 与 [`xkrfer/doona`](https://github.com/xkrfer/doona) 的 `main` 最新提交；拉取后不再更新，本次实际 SHA 会写入 Release 描述（附提交链接）、软件包版本和 `source-revisions.txt`。
- dae 使用其 `go.mod` 指定的 Go 版本和上游 Makefile 编译静态 ARM64 程序，再作为 OpenWrt 软件包集成，不使用 feeds 中的旧 dae/Go 编译它。doona 使用 Node.js 24 和源码声明的 pnpm 版本构建标准版；不需要提前发布 fork Release，路由器也不安装 Node.js。
- 复用保留的 `Config/N60-PRO-237-DAED.txt` 设备/无线种子，通过 `Scripts/N60-Pro-237.py --dae-doona` 替换应用集合。新变体不包含 daed 或 LuCI 的 dae 配置编辑器，配置统一由 doona 管理。
- 默认不启动 dae。在 LuCI「服务 → dae」查看状态、启动/停止/重启、设置开机启动、打开 doona 和查看 token。首次手动启动才生成设备独立 token。开机启动设置保存于 `/etc/config/dae`，与手动启停独立，并保留到升级备份中。底层 rc.d 链接保持启用，由 init 的 `boot()` 检查 UCI 开关。
- doona 默认地址为 `http://路由器LAN地址:9527/ui/`，仅在 dae 运行时可访问。也可通过 SSH 查看 `/etc/dae/api.dae` 中的 token。沿用默认防火墙，不添加 WAN 放行规则；API 监听 IPv4。
- LuCI 页面提供「运行日志」及刷新按钮，显示系统日志中最近 200 行 dae 记录，包含配置校验失败信息和 procd 收集的运行输出。日志位于内存，重启后不保留。
- 默认规则全部直连。在面板中添加节点、订阅、分组和代理规则后才会代理。六个配置模块放在 `/etc/dae/config.d/`，`/etc/dae/` 纳入升级备份；更改 API 设置后用 `/etc/init.d/dae restart` 重启。
- 不安装可选字体。完整构建会通过 QEMU 运行 ARM64 dae 的配置校验，再检查最终 manifest 中两个 fork 的 SHA 和镜像大小。成功后发布 `N60-PRO-237-DAE-DOONA-运行ID-尝试次数` Release。

本变体仍待云编译和实机验证，沿用上述原版设备与 96MiB 镜像预算约束。main 更新可能改变工具链或 API 要求，失败时检查 applications.log 和固件构建日志。

## AI 选择性同步 Scripts

`Scripts-Sync` 每天北京时间 04:00 检查 CI 上游，仅分析 `Scripts/` 目录的变化。其他设备配置、工作流和仓库文件不会进入 AI 候选列表。

同步策略：

- 上游新增的通用脚本可由 AI 选择后引入；
- 已有脚本以本地版本为准，AI 只选择性合并有用的上游修改；
- 上游删除、重命名、高风险或无法判断的变化不会自动处理；
- 合并结果必须通过 N60 Pro 专属目录检查、冲突标记检查、`bash -n`、ShellCheck 和 `git diff --check`；
- 验证完成后更新 `bot/scripts-sync` 分支并创建 PR；仅在明确启用自动合并且 AI 未标记高风险时尝试自动合并。

在仓库 `Settings → Secrets and variables → Actions` 中配置：

| 类型 | 名称 | 说明 |
| --- | --- | --- |
| Secret | `AI_API_KEY` | AI 接口密钥 |
| Variable | `AI_BASE_URL` | API 根地址，通常包含 `/v1`，末尾不要包含具体接口路径 |
| Variable | `AI_MODEL` | 自定义模型名称 |
| Variable | `AI_API_MODE` | `responses` 或 `chat_completions`，默认 `responses` |
| Variable | `AI_STRUCTURED_OUTPUT` | 接口支持 JSON Schema 时设为 `true`，默认 `false` |
| Variable | `AI_AUTO_MERGE` | 允许定时任务自动合并安全 PR 时设为 `true`，默认 `false` |
| Variable | `UPSTREAM_REPO` | CI 上游仓库，默认 `VIKINGYFY/OpenWRT-CI` |
| Variable | `UPSTREAM_BRANCH` | CI 上游分支，默认 `main` |

自定义 AI 服务必须兼容所选的 OpenAI API 请求格式。不要在 `AI_BASE_URL` 中嵌入密钥。

此外需要在 `Settings → Actions → General` 中允许 Workflow 使用读写权限并创建 Pull Request。若启用 `AI_AUTO_MERGE`，还需要在仓库 Pull Request 设置中启用 Auto-merge；分支保护仍可要求检查或人工审核。

## 产物命名

Release 标签采用 `N60-PRO-年.月.日-时.分-上游提交` 格式，例如：

`N60-PRO-2026.08.19-11.23-cb29312`

三种固件分别只预装 Nikki、HomeProxy 或 dae，文件名包含对应的变体标识。主要固件文件沿用相同的时间和提交标识，例如：

- `netcore-n60-pro-nikki-squashfs-sysupgrade-2026.08.19-11.23-cb29312.itb`
- `netcore-n60-pro-homeproxy-squashfs-sysupgrade-2026.08.19-11.23-cb29312.itb`
- `netcore-n60-pro-dae-squashfs-sysupgrade-2026.08.19-11.23-cb29312.itb`
- `netcore-n60-pro-nikki-config-2026.08.19-11.23-cb29312.txt`

dae 版本会单独启用 eBPF、内核 BTF、cgroup BPF 和 XDP sockets。工作流在 `make defconfig` 后检查这些必需项；如果当前上游内核不再支持其中任一项，构建会立即失败，不会发布缺少 dae 核心能力的固件。

构建缓存分为四部分：一份共享的 host/toolchain 缓存、Nikki/HomeProxy/dae 三份独立的 `.ccache`，以及一份共享的 `dl` 源码包缓存。新上游提交会优先恢复对应变体最近一次缓存；首次构建某个变体时还可以回退复用其他变体的公共编译结果。

`Config/N60-PRO.txt` 里的 `CONFIG_DEVEL=y` 与 `CONFIG_CCACHE=y` 必须成对保留：`make clean` 每次都会清空 `build_dir`，只有 ccache 命中才能避免软件包被完整重编。工作流在 `make defconfig` 后会校验 `CONFIG_CCACHE=y`，丢失时会直接报错而不是静默变慢。

## 目录说明

- `Config`：N60 Pro 固件配置
- `Scripts`：软件包与默认设置脚本
- `.github/workflows`：自动检查、编译、发布和清理工作流

## License

[MIT](LICENSE)
