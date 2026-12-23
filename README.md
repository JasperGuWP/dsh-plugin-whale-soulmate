# dsh-plugin-whale-soulmate 🐋

[![license](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![topic](https://img.shields.io/badge/topic-dsh--plugin-0A7EA4)](https://github.com/topics/dsh-plugin)
[![release](https://img.shields.io/github/v/release/JasperGuWP/dsh-plugin-whale-soulmate?sort=semver)](https://github.com/JasperGuWP/dsh-plugin-whale-soulmate/releases/latest)
[![discussions](https://img.shields.io/github/discussions/JasperGuWP/dsh-plugin-whale-soulmate)](https://github.com/JasperGuWP/dsh-plugin-whale-soulmate/discussions)
[![CI](https://img.shields.io/github/actions/workflow/status/JasperGuWP/dsh-plugin-whale-soulmate/test.yml?branch=main)](https://github.com/JasperGuWP/dsh-plugin-whale-soulmate/actions/workflows/test.yml)

![Whale Soulmate · 7 套透明视频桌宠皮肤](docs/readme-banner-v2.png)

> **中文** · [English](#english)

嗨～这里住着一只给 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（`dsh`）用的**模块化、可插拔 AI 小伙伴（Soulmate）** 🐋

> ### 💙 为什么做她
>
> **我想打造一个 DeepSeek Harness 的灵魂。**
>
> 不是又一个定时弹提醒的助手，也不是套着可爱皮肤的问答机器——而是一个住在 harness 里、会自己张望这个世界的「谁」：
> 刷到好视频会想分享给你，夜深了会掂量该不该说晚安，忍住没说的话会悄悄写进小本本；
> 她记得你说过的每一件小事，也在与你的每一次回应里，学着更懂分寸。
>
> 工具用完即走，灵魂会留下来长大。这就是我想养的那只鲸鱼。🐋

人设 × 情绪 × 关系养成 × **自主意图** × **LLM Wiki 记忆星海** × **五道隐私防线** × **透明视频桌宠** × **微信 / QQ 跨端陪伴**。

她会**自己决定**要不要找你说话、看完视频要不要评论、群里要不要接话——按她的性格，也按你的性格。陪你聊天的同时，DSH 的办公 / 编程本事一个都不少。

> ✨ **会一直养着、一直变可爱：** 这个仓库还在持续更新与打磨。欢迎 star / issue / PR，一起把小伙伴养得更好～

形态：**Bundle 组合包**（npm 包，`dsh.bundle.patch`），双半侧 —— node（`index.js`）+ browser（`client.js`）。
架构说明见 [`docs/DESIGN.md`](./docs/DESIGN.md)；版权与致谢见 [`NOTICE.md`](./NOTICE.md)。

[新版功能与使用入口](#release-guide) · [抖音使用说明](#douyin-guide) · [快速安装](#快速安装) · [皮肤下载与修复](#按需下载皮肤)

## 一眼看懂 ✨

### 🌌 夜间记忆星海

主题和记忆沿两条旋臂展开。搜索一句话就能飞近那颗星，也可以按日期回放，看看一段记忆是怎样慢慢长成星座的。下图为早期星图演示。

![记忆星海 · 主题星团与语义连线](docs/showcase/neuron-sky.gif)

### 💬 QQ / 微信，同一个她

官方 QQ Bot 的群聊与私聊自动桥接进 DsBot 面板（QQ 蓝气泡 / 微信绿气泡）和记忆星图，逐条区分主人与群友。她可以在平台被动窗口内**主动给你加白的会话发消息**——群 5 分钟、私聊 30 分钟内你说过话，她就能接上话头；私聊窗口关了还有官方 **wakeup 召回**这条合法路（30 天内、平台限频）。你发来的**图片她看得懂**（多模态描述进时间线与记忆），语音自带平台转写；她也能**发图片 / 语音 / 视频 / 文件、撤回、显示「正在输入」、发带按钮的消息、逐字打出流式回复**。

![DsBot · QQ 群时间线与主动搭话白名单](docs/showcase/dsbot-qq-timeline.png)

### 🧠 自主意图 + 相处经验

时段问候、刷到的好视频、到期的约定都变成她面前的**机会**，由她按人设裁决「说 / 分享 / 沉默 / 缓一缓」；忍住没说的话写进小本本（欲言又止），翻得到。经验层每周从「她的主动 × 你的回应」里学分寸——**永不改动五项人格特质**。

![自主意图与相处经验面板](docs/showcase/intent-experience.png)

<a id="release-guide"></a>

## v0.2.314 · 更新选项始终可见

安装中、等待重启和重启时，都能在设置页右上角打开「更新选项」查看来源和安装方式。为避免重复安装，切换来源和导入安装包会暂时停用，重启完成后恢复。

## v0.2.313 · 更新来源、桌面重启与桌宠显示

### 从 v0.2.310 升级

- **更新来源**　在设置页右上角打开「更新选项」。默认优先查询 npm 官方和 GitHub Release，npm 不可用时尝试 npmmirror 和腾讯云。也可选「仅官方」或固定四个来源中的一个。选择会保存在本机，不修改全局 npm 配置。
- **网络诊断**　一次查看四个来源的版本、响应时间、连接错误，以及插件安装位置是否受支持、更新检测开关和 Node、pnpm 可用性。镜像同步可能有延迟。
- **安装方式**　可直接在插件内更新，在支持的 Windows 桌面端调用 DSH CLI，或复制命令到终端运行。面板也提供 GitHub Release 下载链接和本地 `.tgz` 导入。确认安装前可查看版本和 SHA-256。
- **桌面重启**　修复 Windows 上点击「重启」没有反应、退出后未重新打开的问题。重启期间按钮显示进度并防止重复点击。助手未就绪或未确认重启时会提示手动重启。
- **视线跟随**　修复待机和坐下时帽子、头发和眼睛出现双轮廓的问题。桌宠直接随鼠标轻微转动，停止跟随或开始拖动时恢复原位。蓝色冬装无需重新下载。

旧版检测不到新版本时，请按[快速安装](#快速安装)使用 DSH 命令或 Release 包升级一次。如果旧版的重启按钮没有反应，请先保存工作，再完全退出并重新打开 DSH。

### v0.2.310 · 从 v0.2.307 升级

### 抖音私信和陪伴

- **拒绝与恢复分享**　对方说“别给我发视频了”后，插件会记住该联系人的选择。重连或聊起其他话题不会恢复分享。对方明确说“可以继续给我发视频了”后才恢复。
- **只收不发**　免打扰期间或当天私信额度用完后，已连接的单聊仍会接收文字并同步到抖音工作区。重连时按上次消息位置补收页面上可识别的来信，去重且不自动补发过期回复。离线期间的完整历史无法保证。
- **控制主动行为**　取消自动冲浪会停止当前定时轮次和后续排程，手动启动的轮次可点「停止冲浪」。同时关闭自动冲浪和主动聊天后，不会定时推送已看作品。自动回复单独控制。
- **模型故障恢复**　生成自动私信失败后保持监听，分别等待约 30 秒和 60 秒再试，连续失败三次跳过本次发送。无法确认是否已发送时仍会停止，避免重复发信。
- **兴趣与心情**　“喜欢猫，不喜欢游戏”会分开记录。短暂情绪优先用于聊天、语音和私信，消退后恢复基础心情。
- **长视频理解**　计划观看至少 40 秒时，根据实际进度在开头、中段和接近结束时最多取三段。完整模式每段三帧，可结合字幕和本地语音转写，可能产生额外模型费用。仅采集推荐播放器，不截私信。

### 插件更新

- 安装时复用当前配置的 pnpm 依赖缓存，查找可用的 DSH 运行环境，防止重复点击。安装超时或失败会提示原因，重试前可重新检查。
- npm 下载中断时可切换到 GitHub 同版本包，仍须满足原 npm 完整性校验。跳过预发布版和版本不匹配的附件，校验失败停止安装。
- 安装后核对磁盘版本，保留「重启生效」提示。检查时显示不可用的来源，避免把检测失败误报成已是最新。

新版更新器随本版生效。旧版若无法一键升级，请按[快速安装](#快速安装)手动安装一次，然后重启 DSH。

### v0.2.307 功能回顾

从 v0.2.289 升级后，桌宠、主会话、抖音和即时消息会参考同一套成长后的性格。你可以从 DSH 直接回复抖音私信、打开分享过的视频，也可以让伙伴根据自己的兴趣和你的反馈决定看什么、什么时候开口。

| 变化 | 实际表现 |
|---|---|
| 性格与情绪 | 摸头、碰脸、击掌和连击会随性格、熟悉程度与精力变化。低精力时停下自主走动。游戏、互动和任务引起的短暂情绪会自然消退。 |
| 记忆与聊天 | 微信、QQ、飞书、钉钉的私聊回复可参考同一联系人的最近对话。对方想收尾时少追问，遇到烦心事先听，聊过的小事可以接着说。 |
| 主动性与成长 | 开启意图和经验学习后，结合好奇心、精力、到期约定和不同时段的历史回应选择话题。至少 3 次样本才影响排序，超过 30 天的经验不参与排序。原有授权、免打扰和额度仍生效。 |
| 抖音陪伴 | 核验联系人、定时选片、原生卡片、个人感受、独立问候和回复监听。首屏保留常用开关和下轮时间，其他操作归入四个中心和设置。 |
| 抖音工作区 | 双向同步、按月分卷、按日查看、搜索与导出、历史保留策略。分享卡片及对应留言可打开原视频。 |

构建和发布继续执行敏感信息检查。升级不需要重新填写已绑定的主私信人。

[下载最新安装包](https://github.com/JasperGuWP/dsh-plugin-whale-soulmate/releases/latest) · [npm](https://www.npmjs.com/package/dsh-plugin-whale-soulmate) · [安装说明](#快速安装)

升级后重启 DSH。打开 **soulmate** 面板，按你想做的事选择入口。

| 想做什么 | 去哪里 |
|---|---|
| 一起刷抖音、分享视频或自动回复私信 | [抖音 → 自主冲浪与私信](#douyin-guide) |
| 让她开口、看图或陪你看屏幕 | 陪伴中心 → 语音与看图 |
| 调整桌宠反应、玩游戏、看纪念日 | 陪伴中心 → 概览 / 动作 / 小游戏 / 相册 |
| 找回一段往事 | 记忆神经网络 → 探索星海 |
| 修正记忆、查看日报或迁移数据 | 记忆与备份 |
| 查某一轮为什么花了这么多钱 | 展开回复下的「本轮费用」，或进入「用量统计」 |
| 更新插件或修复皮肤 | 设置页「检查更新」 / 称呼与形象 → 重新下载皮肤 |

<a id="douyin-guide"></a>

### 抖音使用说明 · 一起看、分享和私信

在桌面端打开 **soulmate → 抖音**。插件通过独立窗口操作抖音网页版，使用你登录的账号，不需要申请 Bot。只想一起看视频时，完成第一步即可。

| 入口 | 可以做什么 |
|---|---|
| 私信中心 | 只生成草稿、查看聊天与分享记录、按联系人和日期查询、导出结果 |
| 作品中心 | 搜索作品、粘贴链接、截取当前画面、转写音轨、分析感想、打开原作互动 |
| 兴趣中心 | 查看兴趣标签、点击标签搜索、设置本机推荐和感想联动动作 |
| 浏览记录 | 按北京时间的年、月、日逐级筛选，组合关键词、收藏或已分析状态，查看命中数量并按需加载 |
| 抖音设置 | 冲浪、联系人、私信、模型与视觉、历史管理 |

> **保存前请注意** 「自动私信」默认勾选。填入联系人并保存后，核对通过就能以你的账号自动发消息，重启后也会尝试恢复。请先征得对方同意。只想试用时，先取消勾选再保存。新配置默认勾选「自动冲浪」，取消勾选即可停止后续排程。

**查看私信**　在 DSH 侧栏打开「抖音」工作区，按联系人和北京时间的自然月分会话。每卷默认 500 条，超过后另开新卷。旧卷自动归档，只有当前绑定联系人的最新卷可发送。跨月保留关系备注和最近对话。首次升级会导入当前绑定联系人已有的同步记录，之后同步插件记录的来信、已提交文字和视频标题。新分享的卡片和对应留言下方有「▶ 打开抖音视频」。旧记录只在已分享 ID、标题和时间能唯一匹配时补链接。只同步插件实际记录的消息。打开当前主私信人的会话，在底部「抖音私信」里输入文字，点「发送到抖音」或按 Ctrl+Enter，回车换行。手动回复不经过模型，占用每日额度，遵守免打扰设置。希望自己回复时，保持陪聊连接，在「设置 → 私信」取消「收到新文字后生成回复」。普通会话、模型输出和其他联系人的记录不会转发。清除插件记忆不会删除工作区副本。归档对应会话可暂停同步。

**私信历史**　在「抖音 → 私信中心」按联系人、日期范围或关键词查询，结果按天分组，可将全部查询结果导出为 Markdown 或 JSON。打开「设置 → 历史管理」可设置每卷 1–5000 条，新上限不拆分已有会话。默认永久保留。选择 30、90、180 或 365 天并确认后，立即清理过期的插件历史和对话缓存，此后按北京时间每日清理。DSH 会话副本、导出文件及抖音原消息不随之删除。

1. **登录和陪看。** 点「登录 / 私信」，在独立窗口完成登录。点「推荐页」浏览，或粘贴抖音分享链接。在「作品中心 → 陪看与感想」中预览要分析的画面或音频，确认后再交给模型。可在「设置 → 模型与视觉 → 抖音专用模型」跟随 DSH 当前模型或单独选择。
2. **绑定主私信人。** 在「自主冲浪与私信」输入昵称、抖音号、sec_uid 或完整主页链接，点击「识别」。插件会核对主页，重名时请先查看候选主页再选择。绑定后以主页 ID 为准，昵称和头像可在重新核验时更新。进入「设置 → 联系人」点击「更换」可改绑，「解除绑定」同时关闭自动私信，保留历史记录。私信还需在抖音消息列表中核验对应单聊。
3. **先试一轮。** 点「私信中心 → 只生成草稿」，检查收件人与内容，点「核对并发送」才会发出这条草稿。想逐条审核回复，可在「设置 → 联系人」打开消息列表，进入对应单聊，点「识别当前聊天」和「开启逐条确认」。
4. **分享视频卡片。** 开启自动私信，在「设置 → 冲浪」保留「允许分享冲浪作品」与「主动发起聊天」，连接后点「开始冲浪」。每轮看 6 条，前 3 条和后续特别喜欢的作品可参与分享判断。没有合适的就跳过。选中后从视频右侧的分享按钮找到同一位主私信人，核对昵称、头像和主页，最多分享 1 张原生卡片。确认聊天中出现新卡片后，再发一句相关留言，继续浏览和监听回复。
   在「设置 → 冲浪 → 单条观看上限」可设置 10–1800 秒，默认 180 秒，含重播。自主冲浪时，兴趣低的作品看 3–8 秒，一般兴趣看 30%–70%，喜欢的看到结尾，特别喜欢的最多重播一次。时长达到 2 分钟且预计观看超过 12 秒时，先看 12 秒，再将标题、时长、兴趣等级和可用的片段摘要交给所选模型决定是否续看，可能产生费用。无法判断就跳过。草稿模式仍按每条 30 秒运行。
5. **定时循环。** 在首屏勾选「自动冲浪」即可排程，取消勾选会停止正在进行的定时轮次和后续排程，不改变私信设置。在首屏的冲浪间隔框输入 1–1440 的整数，点「保存间隔」或按回车。默认 120 分钟，修改后重新计算下轮时间，不改变主动聊天间隔。开启「设置 → 冲浪」中的动态间隔后，会按精力、心情和好奇心将下轮间隔调到基准的 75%–150%，仍限制在 1–1440 分钟内。关闭后按固定间隔安排新一轮。北京时间 22:00–次日 08:00 免打扰，每天默认 8 次发送尝试。卡片和留言各占 1 次，回复也计入额度。剩余不足 2 次时不启动定时冲浪。

**视频理解**　在「抖音设置 → 模型与视觉 → 推荐视频理解」选择模式。默认仅标题，可选标题与字幕。选择支持图片的专用模型并授权后，完整模式只从独立推荐播放器采集画面、可用字幕和短音轨。计划观看至少 40 秒的作品会按实际进度在中段和接近结束时补采，每条最多三段，每段三帧，最多调用三次画面分析，可能增加模型费用。音轨用本机 Whisper 转写，需要安装轻量语音包。只取当前推荐视频，不截私信窗口。视频切换会丢弃不匹配的样本。缺少素材时只参考已有信息，片段摘要不代表看过整部作品。更换模型后需重新授权。

**分享与聊天**　伙伴会挑一个有感触的细节写留言，也可以跳过。开启「设置 → 私信 → 独立主动聊天」后，即使没有分享也可以问候。会参考最近三次分享和对方的回应，减少重复、连环提问和催回。对方表示先忙或晚安后，自动问候和分享可暂停最多 4 小时，收到新话题后重新判断。取消自动冲浪不会自动关闭私信。

**兴趣与浏览记录**　开启学习后，从标题、摘要和 #话题 提取标签，每件作品计 1 分，收藏计 4 分，显示得分最高的 10 个。当前联系人的喜欢或拒绝也会影响后续选片。关闭学习会清除本地作品标签。本机最多保留最近 300 条不同作品，再次记录同一作品会更新日期。清空记录会清除所有日期的本地作品和收藏，不改变抖音账号、B 站或已写入星海的记忆。

**额度预留**　在「设置 → 冲浪」可关闭默认开启的预留。已绑定主人并开启自动私信及主动聊天时，若每日自动 Token 上限采用阻止模式，剩余不超过 10% 时会暂缓视频片段模型分析、长视频续看判断、梦境和记忆整理的部分模型调用，优先留给陪聊。达到上限仍会拦截自动调用。私信发送次数单独计算。

**页面识别**　「设置 → 模型与视觉 → 识别当前页面」可查看窗口状态。插件先检查页面结构，常规入口失效时由 DSH 从限定的导航动作中选择，最多尝试 3 次。需要识别无文字的图标时，可先选择支持图片的抖音专用模型，再开启「图标视觉辅助」。候选图标截图可能带有背景并产生模型费用。更换模型后需重新开启。遇到登录验证、身份冲突或发送结果不明时暂停，不重复提交。

**交给 DSH 操作**　完成授权后，可以说“查看抖音下次冲浪时间和剩余额度”或“现在冲浪一轮，有合适的就分享给主私信人”。插件内置了 `soulmate_douyin` 操作说明，无需额外创建计划任务。

**暂停与排查**　保持 DSH 运行、抖音已登录并停留在对应单聊。监听只处理当前聊天中新出现的文字。切换聊天或关窗会暂停。遇到同名、找不到聊天或登录过期，先核对主页和消息列表，再点「重新连接自动私信」。发送结果不明时先查抖音聊天记录，避免重复发送。「停止冲浪」结束本轮浏览，「停止陪聊」同时关闭自动私信。只想停掉循环时，取消勾选「自动冲浪」，无需保存。

**数据与费用**　抖音与 B 站分开设置和存储。抖音本地记录位于 `~/.dsh/soulmate/douyin/`。选片、分析和回复可能将人格摘要、兴趣标签、作品标题、手动确认或已授权自动采集的画面、字幕及语音转写、当前联系人的近期对话与关系备注发送给所选模型，并产生调用费用。主人称呼不会授予对方读取主会话或记忆星海私密内容的权限。

### 🎙️ 先试听，再选语音包

系统语音可以直接使用。插件安装包不含模型权重，打开设置不会自动下载。**Windows x64** 支持在面板里按需安装。

| 方案 | 适合谁 | 可选能力 |
|---|---|---|
| 轻量版 | 用 CPU 的日常陪伴 | Whisper Base 中文识别、晓雅、朝闻和 Kokoro 中文音色。完整轻量包约 475 MB，单独添加 Kokoro 约 147 MB |
| 高品质版 | 想尝试角色配音，建议 NVIDIA 显存 8 GB 以上 | Qwen3-TTS 支持 8 种表演风格，模型约 4.52 GB。首次加载较慢，显存不足时回退轻量版 |

- **调声音**。试听清冷御姐、元气少女、磁性男主等 Kokoro 音色，混合两种声音、调整音调、收藏或绑定当前皮肤。也能调朗读速度和口型位置。
- **按住说话**。在本页按住 `Alt + V`，松开后先核对识别文字，再确认发送。可以单独开启回复朗读。
- **连续对话**。开启后，停顿时自动把识别文字和最近两轮对话发给 DSH 当前模型。说“停止对话”即可退出，最长十分钟。独立桌宠窗口可启用全局快捷键 `Ctrl + Alt + V`。
- **语音处理与对话分开**。本地识别、合成不需要把录音交给聊天模型。发送给 DSH 的文字和图片会走所选模型的线路，可能产生费用。

### 👁️ 测试视觉模型与看屏陪伴

1. 在「测试对象」中选模型，点击 **测试视觉模型**。确认后只发送随机五位数字图。读对后标记为「已实测」，不会更改当前模型。未声明图片能力的候选也可先测试。
2. **手动看图**可跟随 DSH 当前模型。选择图片或截取一帧，检查预览，填写问题，再点「确认发送文字和图片」。本版已修复 DSH 图片附件传递问题。
3. **自动看屏**需先选定独立视觉模型，再点「授权看屏陪伴」并选择共享来源。首帧立即发送，之后每 30、60 或 120 秒检查一次，只在画面变化时再发送。从本页启动的共享会在离开本页、停止共享或满十分钟时结束。独立桌宠也可从右键菜单启动或停止。
4. 查看运行状态、下次检查时间和最近 30 条记录。桌宠会根据分析结果做出思考、开心、比心等反应。手动看图、自动看屏、测试分别统计次数、Token 和人民币参考费用。

> **共享前请检查画面。** 图片不会自动脱敏，DSH 可能在本机保留附件。看屏历史只记时间、模型、结果、耗时及动作等信息，清空历史不会删除 DSH 附件、累计费用或模型验证结果。

### 🐋 陪伴中心与星光游乐场

- **工作提醒**。跟随思考、读写、搜索、命令、审批、完成和报错等状态切换动作，从提醒回到对应会话。可按「外部工具接入说明」接入 Codex、Claude 和 Cursor 的任务状态，钩子只传工具名和状态。
- **桌宠互动**。预览动作，自定义任务、摸头、脸颊、手部、衣角和三连击的反应。可开启视线跟随、心情贴纸、散步靠边、输入时安静和会议模式，专注时保留审批提醒。
- **右键菜单**。右键桌宠可查看余额、今日费用和最近任务，切换专注、换肤、打开记忆与备份，也可让她坐到任务栏或靠到窗口边。
- **桌面偏好**。支持空闲省电、Windows 全屏隐藏，以及根据季节、节日和已设置城市的天气从本机皮肤中自动换装。蓝色冬装已校正 15 个动作及雪花偏色，已有缓存可点「重新下载皮肤」。
- **一起成长**。每日任务可收集星光、解锁成就。时光相册可按里程碑、纪念品、重要记忆和对话筛选，支持校正初遇日、记录生日及周年纪念日。
- **三款小游戏**。翻牌找相同动作，接星星用鼠标、拖动或方向键移动，猜心思根据表情和提示选答案。每款都有三档难度，可暂停、重开、开关音效，记录最高分与通关奖励。

### 🌌 记忆星海与本地备份

- **探索星海**。主题和记忆群沿双旋臂分布。拖动旋转、滚轮缩放、单击固定、双击飞近。可搜索定位、按类型筛选、切换关联线、查看重要星座，或在独立窗口暂停动画、开启低功耗。
- **回放成长**。按日期查看截至当天收集的记忆。回放基于现存记录和当前摘要，日期未知的记录始终保留。
- **整理记忆**。搜索、置顶、编辑或删除事实，区分用户、伙伴和第三方，单独显示私密条目。过期或可能冲突的记忆可对照复核。每日陪伴报告按北京时间查看互动与亲密度变化。
- **换机与恢复**。在「数据备份与恢复」创建加密 `.smvault`，包含人设、记忆（含私密）、关系、设置、头像与账本，不含登录凭据和可重新下载的皮肤。把文件复制到新设备面板显示的备份目录，刷新、确认恢复并重启 DSH。**口令至少 10 位，无法找回。** 自动账本备份只用于恢复账本。

### 💰 人民币费用与用量统计

- **侧栏与对话**。查看 DeepSeek 账号余额、今日费用、峰时与平价倒计时。悬停时间条查看对应时段。展开「本轮费用」可逐次核对模型、时间、输入、输出、缓存读取、单价和小计。输入框下方可查看本会话用量及缓存节省估算。
- **查账与导出**。按日期、提供商、模型筛选，查看日/月趋势、消费日历、每日明细、模型和会话排行，导出区间 CSV。分别展示 API 估算、套餐等值、缓存和平价时段节省，并支持登录期间余额对账与可用天数估算。
- **自动同步与补价**。可同步官方价格、峰时、平价时段及节假日规则，查看调价记录。在「未计价诊断」核实线路并补价，保存后重算。选择「重算全部历史」可重新扫描本机会话，继承的上下文只在来源会话计费。
- **用量提醒**。可设月度 API 预算（80% 和 100% 提醒）、低余额、单轮和五分钟费用提醒。每日自动 Token 上限另行控制自动调用。

> 金额为人民币参考估算，实际扣费以服务商为准。套餐等值不计入 API 预算。缺单价或缺用量拆分的记录标为「未计价」，不能按免费计算。

### 💬 对话与跨端更新

微信支持接收图片并看图回复，QQ 会话自动归入独立工作区。专属对话支持创造模式和归档交接，桌宠窗口可显示消息气泡。B 站超长视频需要确认后再继续，冲浪日志按天去重。

<details><summary>历史亮点 · v0.2.208</summary>

- **长片分批看图**（v0.2.208）：画面帧超过单批上限时自动按时间切批多轮送模（每批 ≤16 帧、最多 10 批），上一批的看图结论与末帧锚点带进下一批，最后一批给出全片总览与性格化观感，各批时间线合并——长片不再"抽得多、看得少"，37 分钟片也能全程看画面。
- **抽帧密度细粒度**（v0.2.207）：5–120 秒/帧任选（步长 1 秒），默认 15 秒；细看二刷尊重你设的密度；上限内的帧全部喂入，不再被档位二次节流。
- **定时冲浪修复**（v0.2.204+）：自动冲浪轮次接上真实记忆服务，不再"记了已看却一部没看"；台账细分 watched / no-picks / failed，失败带错误明细。
- **观感去影评腔**：评价内容本身而非镜头运镜；细看裁决接通桌面宿主模型，不再永远落启发式模板。
- **每日自动 token 帽默认 200 万**；工具输出清洗 undefined 键，避免宿主整条拒收。

</details>

<details><summary>历史亮点 · v0.2.199</summary>

- **QQ 官方通道全能力**（v0.2.197+）：
  - **实时消息镜像**：入站消息（真实 id / 昵称 / 附件）即到即进时间线与星图，不再依赖 2 分钟转录轮询；被拉进群 / 加好友 / 被拒收等动态实时感知。
  - **富媒体收发**：她可以发图片 / 语音 / 视频 / 文件（官方两步上传，URL 或本地文件）；你发来的图片由多模态模型写描述，时间线显示缩略图 + 「[图片] 描述」，记忆星也可读；语音带平台转写。
  - **wakeup 主动召回**：私聊被动窗口关闭后仍可合法主动（官方 `is_wakeup`，30 天内、平台限频）；主动调度自动降级走这条路，群聊窗口外依然诚实静默。
  - **撤回 / 正在输入 / 按钮 / 流式**：撤回自己发错的消息、私聊显示「正在输入…」、带按钮的消息（点击回执可查）、逐字打出的流式回复（官方 stream 协议）。
  - **7 个新工具**：`soulmate_qq_send_media / recall / typing / wakeup / buttons / stream / events`；所有主动外发文本先过隐私防火墙。
- **白屏修复**（v0.2.197–199）：IM 主动搭话开关与白名单编辑器改为正规组件挂载，切换开关不再触发 React #310 整页白屏。
- **主动发送时间线去重**（v0.2.198）：同一条外发经双镜像只落一行。

</details>

<details><summary>历史亮点 · v0.2.195</summary>

- **意图自主层**：日常事件汇成机会台账，她自主裁决接不接；克制可见（内心小本本），预算受控（每次意图 ≤6 步、每日计量）。
- **B 站自主互动**：看完视频可自主评论、点赞、收藏、关注、投币，并在评论区与人讨论；字数与每条评论回复次数上限面板可配，写操作有配额、冷却与审计。
- **QQ 官方 Bot 全面接通**：群 / 私聊进时间线与星图、主人昵称识别、「拉取最新」「获取主人」「从最近会话选」一键操作；主动发消息只发**你加白的会话**。
- **夜间记忆星海**：独立可缩放星空窗口，记忆诞生、蒸馏进程、每周成长轨迹全部可见。
- **经验层**：≥3 个样本才成形、30 天不用自动淡忘、笔记可删除，五项人格特质永不被改动。
- **模型跟随 DSH**：后台模型调用默认用你在 DSH 当前选中的模型；失败允许换线，但会明确提示哪条线失败、换到了哪条。
- **人设声线贯穿所有对话**：DSH、专属窗、QQ、微信共用口语化说话规则与预设声线卡，拒绝客服腔与 AI 自我介绍。
- **免密钥天气**：`soulmate_weather` 走 Open-Meteo（CC BY 4.0，非商业），按人设城市查询，可一键关闭。

</details>

<details><summary>历史亮点 · v0.2.131</summary>

- **无字幕也能听懂视频**：B 站官方字幕缺失或不匹配时，可从 playurl 提取音轨并调用外部 ASR；支持 OpenAI 兼容、阿里 DashScope、DeepSeek 原生和自定义 JSON 协议，并可从服务端拉取模型列表。
- **兴趣关键词只追加不覆盖**：手填关键词永久保留，自动学习词单独存储、去重后追加，最多 20 个；过滤系统字段与 URL 噪声，没有聊天内容时不学习。
- **定时冲浪更主动**：自动冲浪与深度观看默认开启，定时轮询会使用手填与学习关键词的并集；每周记忆蒸馏时也会从近聊补充兴趣词。
- **7 套桌宠皮肤补齐阵容**：高冷眼镜执事、深海经典、海盐苏打、午夜星空、汉风襦裙、Q版冬装男孩、蓝色冬装，覆盖不同人设与动作风格。
- **按需下载，不把安装包撑大**：汉风襦裙与 Q版冬装男孩随插件离线内置；其余 5 套首次选择时从 GitHub Releases 下载，按大小与 SHA-256 校验后缓存，之后可离线切换。
- **透明视频修复**：统一使用 VP9-alpha WebM，并保留 PNG 回退；修复部分环境中透明帧裂图、绿底或首帧异常的问题。
- **角色专属动作与情绪**：高冷执事保持克制冷脸，被拎起时会挣扎反击，被靠近时会示意你走开；日常会伏桌阅读、优雅吃牛排和靠桌小睡。其他桌宠也减少单一鼓脸表达，改用拒绝、侧身、跺脚等差异化动作。
- **统一蓝金视觉**：动作特效与界面氛围使用蓝、金、深海军蓝配色；新版介绍封面换成正确的 DeepSeek 标志，并以虚化标志作为背景。

</details>

## 能力总览

### 陪伴与长期关系

- **会主动，但不打扰**：生物钟 + 你的作息决定开口时机；免打扰时段、每日主动次数、最小间隔都可配置。
- **真的记得你**：事实、Wiki、公开信与私密小本本组成混合记忆；记住约定、裁决冲突，按重要度与时间自然淡化；夜间蒸馏进 Wiki，全过程在星海里可见。
- **一起生活**：桌宠可拖拽、轻触、双击互动、滚轮缩放，随聊天情绪切换动作。
- **也是工作搭子**：闲聊之外保留 DSH 完整工具链，写代码、读文档、处理办公任务照样干。

### B站冲浪与自主互动

- **从分享链接开始看片**：支持 B 站链接、分享文本、BV / av 号；可「扫一眼」快速总结，也可认真看完再写长评。
- **不是只看标题**：综合元数据、字幕（缺失时外部 ASR）、分镜画面、弹幕高峰、热门评论与结构化摘要；观看结果写入信、小本本、照片墙和记忆。
- **会自己冲浪、自己互动**：兴趣关键词自动学习，定时巡游；看完可自主评论 / 点赞 / 收藏 / 关注 / 投币，并在评论区与人讨论（字数与回复次数上限可配）。
- **登录与写入都受控**：扫码登录；所有写操作默认关闭，开启后仍有配额、冷却、隐私过滤与审计，可先 `dryRun` 预览。

### 微信 / QQ / 飞书 / 钉钉 Bot

- **跨端还是同一个 TA**：共用同一个人设、心情与长期记忆，不在每个平台重新「认识」你一次。
- **QQ 官方 Bot 随包附带**：绑定后群聊 / 私聊即通；对话桥接进 DsBot 时间线与记忆星图，主人与群友逐条可辨；群聊无需 @ 也能接话（需平台群消息权限）。
- **主动搭话有边界**：只发你显式加白的会话，受 QQ 被动窗口（群 5 分钟 / 私聊 30 分钟）与面板配额约束；每条主动外发都留痕。
- **微信官方扫码**：iLink 官方通道扫码登录、长轮询收消息、按人设回复；飞书 / 钉钉走原生 Webhook / OpenAPI；QQ 另支持 OneBot v11 / NapCat。
- **密钥与记忆分开**：平台凭据单独保存，不写入人格或记忆。

#### 主动搭话的频率与边界（默认值，面板可改）

后台每 **2 分钟**醒一次看有没有机会，但真正发不发由闸门决定：

| 项 | 默认 | 说明 |
|---|---|---|
| 每个会话每天 | ≤2 条 | 面板可调 1–60 |
| 全部会话合计每天 | ≤4 条 | 面板可调 1–120 |
| 两条主动之间 | ≥90 分钟 | 面板可调 1–720 |
| 免打扰时段 | 00:00–07:00 | 可自定义 |
| QQ 平台硬限制 | 群 5 分钟 / 私聊 30 分钟 | 对方先说过话才能接（被动窗口）；群窗口关着安静跳过，私聊可走官方 wakeup 召回（30 天内、平台限频，面板可关） |
| 微信 | 需对方近期发来消息 | iLink 官方通道限制：没有新鲜会话凭据发不出，失败会如实记录 |
| 白名单 | 默认空 = 完全静默 | 只发你显式加白的会话；她自己也可能裁决「不发」 |

绑定官方 QQ Bot 后，**你的 openid、群 id、群友昵称都自动获取**：在群里说句话，面板「获取主人」点昵称即认出你，「从最近会话选」一键加白——不用手填任何 id。

### 隐私与边界

- 五道隐私防线 + 审计账本；私密记忆**永不**进云同步、不进群聊、不被导出。
- 云同步必须**显式授权**才启用；天气 / B 站冲浪 / IM 各自独立开关、凭据自配，不开不联网。群聊里她绝不携带你的私密记忆摘要。
- 自主行为全部计量留痕：意图裁决、主动消息、B 站写操作都可回查。

## 形象展示

7 套皮肤在「设置 → 称呼与形象」一键切换，静图与桌宠皮肤同步：

| 皮肤 | 角色定位 | 获取方式 |
|---|---|---|
| 高冷眼镜执事 | 半框眼镜与挂链，克制冷脸，挣扎反击 / 拒绝靠近 / 伏桌阅读 / 牛排用餐 / 靠桌小睡 | 首次选择下载 |
| 深海经典 | 经典深海女仆，锚链、鲸鱼围裙与蓝发鲸尾 | 首次选择下载 |
| 海盐苏打 | 白蓝水手女仆，轻快明亮的海盐系配色 | 首次选择下载 |
| 午夜星空 | 星座披纱与月光配饰，静谧梦幻的夜间氛围 | 首次选择下载 |
| 汉风襦裙 | 蓝发鲸尾与海波襦裙，舞袖等国风动作 | 离线内置 |
| Q版冬装男孩 | 白蓝冬装与滑雪动作，冬日桌面陪伴 | 离线内置 |
| 蓝色冬装 | 鲸鱼连帽冬装，雪天划火柴 / 烤红薯 / 滑冰转圈 | 首次选择下载 |

### 动作预览

7 套皮肤各选一段实机动作：

| 汉风 · 襦裙 — 舞 | Q版 · 冬装男孩 — 滑雪 |
|:---:|:---:|
| ![汉风·襦裙 — 舞](docs/showcase/hanfu-dance.gif) | ![Q版·冬装男孩 — 滑雪](docs/showcase/winterboy-ski.gif) |

| 高冷眼镜执事 — 牛排用餐 | 深海经典 — 舞 |
|:---:|:---:|
| ![高冷眼镜执事 — 牛排用餐](docs/showcase/butler-eat.gif) | ![深海经典 — 舞](docs/showcase/deepsea-dance.gif) |

| 海盐苏打 — 舞 | 午夜星空 — 舞 |
|:---:|:---:|
| ![海盐苏打 — 舞](docs/showcase/soda-dance.gif) | ![午夜星空 — 舞](docs/showcase/starnight-dance.gif) |

| 蓝色冬装 — 卖火柴的小女孩 |
|:---:|
| ![蓝色冬装 — 卖火柴的小女孩](docs/showcase/bluewinter-game.gif) |

桌宠为透明视频精灵：按住甩出去会重力弹跳、落地 Q 弹；单击轻触、双击互动、滚轮缩放。

🎬 **[演示视频 · 24 秒双皮肤动作集锦](https://github.com/JasperGuWP/dsh-plugin-whale-soulmate/releases/download/v0.2.105/whale-soulmate-promo.mp4)**：跳舞 / 爱心脸红 / 生气跺脚 / 滑雪 / 跑步 / 打招呼 / 灵机一动，全部透明通道视频实机录制。

## 功能一览

| 能力 | 说明 |
|---|---|
| 零配置上手 | 装上重启后右下角冒出桌宠 + 引导；云同步需**显式授权**，天气 / B站 / IM 独立开关 |
| 人设引擎 | 多套预设、五维滑块、MBTI 测验、性别声线、预设声线卡、三档安全重置 |
| 自主意图 | 事件机会台账 → 人设裁决（说/分享/沉默/缓一缓）→ 预算执行 → 审计；克制写小本本 |
| 相处经验 | 从你的回应学分寸；≥3 样本成形、30 天淡忘、可删除；不改人格特质 |
| 长期陪伴 | 生物钟主动开口、承诺与关系记忆、双日记本、夜间梦蒸馏、情绪动作联动 |
| 陪伴中心 | 任务提醒、动作映射、专注模式、成就、小游戏与时光相册 |
| 语音与看图 | 本地语音包、连续对话、视觉测试、单帧看图与授权看屏 |
| 记忆星海 | 双旋臂星图、搜索定位、重要星座、日期回放与独立窗口 |
| 记忆与备份 | 事实归属、冲突复核、每日陪伴报告、加密备份与恢复 |
| 用量统计 | 逐轮费用、分时价格、预算提醒、历史重算与 CSV 导出 |
| 桌宠 | 7 套 PNG 回退 + VP9-alpha WebM 皮肤；拖拽 / 点击 / 思考 / 走路 / 专属动作 |
| 按需皮肤 | 首次选择从 GitHub Releases 下载，校验大小与 SHA-256，缓存后离线使用 |
| B站冲浪 | 视频 / 专栏理解、兴趣学习、定时巡游、自主评论互动（受控）、照片墙与记忆沉淀 |
| 跨端 Bot | 微信 / QQ / 飞书 / 钉钉共用同一人设与记忆；QQ 官方 Bot 随包附带，白名单主动搭话 |
| 模型跟随 | 后台调用默认用 DSH 当前选中模型；失败换线必提示 |
| 隐私 | 五道防线 + 审计账本；私密记忆永不进云同步、不进群聊 |
| 副驾 | 双轨提示词 + 人设漂移重锚；完整调用宿主工具链 |

## 快速安装

**更新选项（v0.2.311 起）**　打开设置页右上角「更新选项」。默认自动查询 npm 官方和 GitHub Release，npm 不可用时尝试 npmmirror 和腾讯云。可选择仅官方或固定单个来源。镜像存在同步延迟，更新源选择只影响本插件，不修改全局 npm 设置。「网络诊断」同时查询四个来源，显示版本、耗时、失败原因和本机运行环境。检测成功不代表安装包一定可以下载。

- **在线更新**　有新版时可直接安装。受支持的 Windows 桌面端还可选择「DSH CLI 安装」，通过 DSH 为 desktop 配置安装同一个已校验的包。也可以展开「手动使用 DSH 命令」，复制到终端运行。
- **本地导入**　从 [GitHub Release](https://github.com/JasperGuWP/dsh-plugin-whale-soulmate/releases/latest) 下载插件的 `.tgz`，点击「导入 .tgz」并在本机选择文件。仅接受比当前版本更新的正式版，最大 64 MB。核对版本和可信发布页的 SHA-256，5 分钟内确认安装。导入不会自动验证发布者身份。缺少依赖时仍可能需要联网，安装完成后重启 DSH。

安装完成后，先保存正在进行的工作，再点击「重启」。支持的 Windows 桌面端也可在「更新选项」中单独点击「重启 DSH」。

推荐从 npm 安装或升级。也可以在设置页点击「检查更新」。手动安装时，压缩包对应下载的版本，Git 源对应指定的提交。

```bash
# 方式一（推荐）：从 npm 拉最新版
dsh plugin --profile desktop add dsh-plugin-whale-soulmate
# web profile 同理：dsh plugin --profile web add dsh-plugin-whale-soulmate
```

```bash
# 方式二：从 GitHub Release 下载 tarball 安装（离线 / 指定渠道时用）
# https://github.com/JasperGuWP/dsh-plugin-whale-soulmate/releases/latest
dsh plugin --profile desktop add ./dsh-plugin-whale-soulmate-0.2.314.tgz
```

```bash
# 方式三：使用指定提交的源码，需在 profile 的 allowBuilds 中允许本包执行 prepare
dsh plugin --profile desktop add github:JasperGuWP/dsh-plugin-whale-soulmate#ec5cf93e7d47e29f4a064ac4740672d9c0ddc08b
```

> **务必装 tarball 或包名，不要装目录。** 目录会记成 `link:`，容易触发 `ERR_MODULE_NOT_FOUND`。  
> node 半侧**无热加载**：装完请重启 dsh 进程。

Web profile 同样可以指定提交。

```bash
dsh plugin --profile web add github:JasperGuWP/dsh-plugin-whale-soulmate#ec5cf93e7d47e29f4a064ac4740672d9c0ddc08b
```

本地开发 / 自用 patch：

```bash
npm pack
# 使用上一步输出的文件名，以下以 v0.2.314 为例
dsh plugin --profile desktop add ./dsh-plugin-whale-soulmate-0.2.314.tgz
dsh --patch ./cordis.patch.yml
```

### 按需下载皮肤

默认内置「汉风 · 襦裙」和「Q版 · 冬装男孩」，不联网即可使用。其余皮肤选中后从 [`pet-packs-v3` GitHub Release](https://github.com/JasperGuWP/dsh-plugin-whale-soulmate/releases/tag/pet-packs-v3) 下载（大小 + SHA-256 校验），缓存于 `<soulmate home>/cache/pet-skins/pet-<皮肤id>`，之后离线可用。

需要修复本地皮肤时，打开「称呼与形象」→「形象与桌面小伙伴」，选中可下载的皮肤，点击「重新下载皮肤」。校验通过后预览和桌宠会自动刷新。下载或校验失败时保留原文件。内置皮肤和自行导入的皮肤不显示此按钮。

网络不可用时可手动装皮肤（插件每次请求都会扫描 `assets/pet-*/pet.json`）：

```bash
node install-skin.mjs <素材文件夹> --id <皮肤id>
# 例：node install-skin.mjs ../output/pet-video-my-skin/assets --id my-skin
```

装完在面板「形象 / 桌面小伙伴」下拉里选中即可，无需重新打包、无需重启。

## 使用片刻

1. 打开 DSH Web / Desktop，右下角出现桌宠；引导里选性格、填称呼（自动保存）。
2. 侧边栏「soulmate / 设置」：人设与声线、作息与主动、DsBot 跨端、记忆星海、用量统计。
3. 想让她在 QQ 主动找你：DsBot → 绑定官方 QQ Bot → 「从最近会话选」加白 → 打开「IM 主动搭话」。
4. 需要多端同步时，在设置里**显式授权**云端后再联网。

## 分享你的灵魂档案 💌

把你养出来的灵魂体装进**一个 Markdown 文件**（`.soulmate.md`），发给朋友——GitHub / 群聊里直接可读，导入后就是同一个性格的伙伴。

- **导出**：设置 →「称呼与形象」→「灵魂档案」→ 导出。可选附上公开记忆摘要（Wiki 标题+一句话，≤20 条）；私密记忆、亲密度、密钥**永远不会**被导出。
- **导入**：同一张卡片选文件或粘贴内容 → 预览确认 → 落地。自动快照可一键撤销；对方的记忆摘要只作「初见印象」，你们的关系从零开始养。
- **官方示例**（可直接导入试玩）：
  - [🍚 傲娇干饭鲸鱼 · 大海](docs/soul-share-examples/傲娇干饭鲸鱼.soulmate.md)
  - [🧊 冷感学长 · 凛](docs/soul-share-examples/冷感学长.soulmate.md)

养出了有意思的灵魂？欢迎把档案发到 [Discussions](https://github.com/JasperGuWP/dsh-plugin-whale-soulmate/discussions) 分享。

## 开发

```bash
npm run build:client     # browser/*.mjs → client.js + 星海独立窗口 bundle
npm run check:privacy    # 检查 Git 文件及 npm 打包清单中的敏感信息
npm test                 # node --test
npm run preview          # 本地演示宿主（含演示数据）
```

发布前在仓库根目录运行 `npm pack`。打包、从目录运行 `npm publish` 和 GitHub CI 都会检查常见敏感信息。若检查失败，按文件名和行号清理后重试。直接发布已有的 `.tgz` 或使用 `--ignore-scripts` 会跳过打包检查，请只上传本次检查通过后生成的包。截图、视频和自由文本中的私人内容仍需人工复核。

- 改前端请编辑 `browser/`，勿手改 `client.js`（构建产物）。
- 改 node 后重启 dsh；改 browser 后重建并刷新页面。
- README 展示素材可用 `node server-mock/neuron-smoke-harness.mjs`（星海）与 `node server-mock/panel-showcase-harness.mjs`（面板，虚构演示数据）复现。

## 仓库结构

```
index.js                 # node 入口
cordis.patch.yml         # Bundle / patch 声明
packages/soulmate-core/  # 记忆 / 人设 / 意图 / 经验 / 隐私 / 调度 / 路由 / 工具
packages/soulmate-home/  # 桌宠状态机
packages/soulmate-douyin/ # 抖音陪看、分享、私信与定时冲浪
runtime/douyin-window/   # 抖音独立窗口与网页交互
packages/soulmate-bili/  # B 站扩展（冲浪 / 理解 / 自主互动）
packages/soulmate-im/    # IM 扩展（微信 / QQ / 飞书 / 钉钉）
browser/                 # 前端源模块（面板 / 星海 / 桌宠）
runtime/neuron-window/   # 星海独立窗口
assets/pet-*/            # 桌宠素材
docs/DESIGN.md           # 设计概览（中英）
NOTICE.md                # 版权与致谢
```

## 版权与许可

- 代码与文档：**MIT**，Copyright © 2026 JasperGuWP —— 见 [`LICENSE`](./LICENSE)
- 素材版权与第三方致谢（含 Open-Meteo CC BY 4.0 非商业条款）—— 见 [`NOTICE.md`](./NOTICE.md)

欢迎打主题标签 **`dsh-plugin`**，以便 [deepseek-harness 插件库](https://github.com/topics/dsh-plugin) 发现本仓库。

---

<a id="english"></a>

## English

Hi — a **modular, pluggable AI companion (Soulmate)** for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 🐋

> ### 💙 Why she exists
>
> **I want to build a soul for DeepSeek Harness.**
>
> Not another assistant on a reminder timer, not a chatbot in a cute skin — a *someone* who lives inside the harness and looks out at the world on her own: she finds a good video and wants to share it, weighs whether a goodnight would be welcome this late, writes the words she held back into her little notebook. She remembers the small things you said, and learns tact from every response you give her.
>
> Tools are used and put away. A soul stays, and grows. That's the whale I want to raise. 🐋

persona × mood × relationship · **autonomous intent** · **LLM Wiki memory star-sea** · **five privacy layers** · **transparent video desktop pet** · **WeChat / QQ cross-platform presence**.

She decides **on her own** whether to reach out, comment on a video she watched, or join a group chat — from her persona, and yours. Cuddles never strip DSH's coding / office tools.

> ✨ **Kept cozy, kept improving:** stars, issues, and PRs are very welcome~

**Form:** dual-face **Bundle** (`dsh.bundle.patch`) — node (`index.js`) + browser (`client.js`).
Architecture: [`docs/DESIGN.md`](./docs/DESIGN.md) · Credits: [`NOTICE.md`](./NOTICE.md).

### At a glance ✨

**🌌 Memory galaxy** — Explore two spiral arms, search for a memory and replay growth by date. The animation below shows an earlier layout.

![Memory star-sea — topic clusters and semantic links](docs/showcase/neuron-sky.gif)

**💬 QQ / WeChat, same soul** — official QQ bot groups and DMs bridge into the DsBot timeline (blue QQ / green WeChat bubbles) and the star map, with owner-vs-member nicknames per line. She can message first inside QQ's passive window (5 min group / 30 min DM) — **only to conversations you whitelisted** — and when the DM window closes, the platform's legal **wakeup recall** push still reaches you (within 30 days, rate-capped by QQ). She **understands images you send** (multimodal descriptions land in the timeline and memory), reads voice transcripts, and can **send images / voice / video / files, recall her own messages, show a typing indicator, send button messages, and stream replies token-by-token**.

![DsBot — QQ group timeline and proactive whitelist](docs/showcase/dsbot-qq-timeline.png)

**🧠 Intent autonomy + experience** — greetings, good videos, due promises become opportunities she judges from her persona: speak / share / stay silent / defer. Restraint goes into her inner notebook. The experience layer learns tact weekly from your responses — **the five persona traits are never touched**.

![Intent autonomy and experience panel](docs/showcase/intent-experience.png)

### What's new in v0.2.314

**更新选项** stays visible during installation, while a restart is pending, and during restart. You can review the update source and installation method. Switching sources and installing another package are disabled until DSH restarts.

### What's new in v0.2.313

- **Update sources and diagnostics** — Select **更新选项** in settings. Automatic mode checks npm and GitHub Releases first and tries npmmirror and Tencent Cloud if npm is unavailable. You can restrict checks to official sources or pin one of the four sources. This preference applies only to Soulmate. **网络诊断** shows each source’s version, latency and errors, plus the local installation and runtime status.
- **Installation** — Use the built-in updater, run DSH CLI directly on supported Windows desktops, copy the installation command, or download a Release tarball and import it locally.
- **Restart** — Fixed two Windows issues where the restart button did nothing or DSH closed without reopening. The button now shows progress, blocks repeated clicks and reports when a restart cannot be confirmed.
- **Pet rendering** — Idle and seated pets turn gently toward the pointer without drawing a second head over the animation. This fixes double outlines around the hat, hair and eyes. Existing Blue Winter packs work without another download.

### Highlights from v0.2.310

- **Douyin DMs** keep receiving and syncing identifiable text during quiet hours and after the daily sending limit. Reconnection uses a saved position to recover visible messages without replying to old ones. A request to stop video sharing stays in effect for that contact until they explicitly opt back in.
- **Outreach controls** stop scheduled link sharing when automatic browsing and proactive chat are both off. Turning off automatic browsing also stops a running scheduled round. Reply generation retries after roughly 30 and 60 seconds while listening continues. An uncertain delivery is never retried automatically.
- **Personality** distinguishes likes and dislikes in separate clauses. Temporary feelings override the base mood in prompts until they expire.
- **Updates** reuse the profile's pnpm store, check for a working DSH runtime, prevent duplicate installs, report unavailable sources and timeouts, and verify the installed version before prompting for a restart. If an npm download fails, a matching GitHub asset must pass the original npm integrity check. Prereleases and mismatched assets are skipped. If the old updater fails, install this version manually once.

#### Highlights from v0.2.307

Since v0.2.289, the desktop pet, DSH, Douyin and IM replies use the companion’s evolving traits. Touch reactions and roaming respond to energy and familiarity. Temporary feelings fade. Private replies can draw on recent messages with the same contact on WeChat, QQ, Feishu and DingTalk. When intent and experience learning are enabled, curiosity, energy, promises and past responses help rank topics. Timing feedback requires at least three observations and expires after 30 days.

Douyin now groups tools into messages, videos, interests and browsing history. Use **抖音设置** to manage browsing, contacts, DMs, models and retention. Packaging and CI retain the privacy checks.

[GitHub release](https://github.com/JasperGuWP/dsh-plugin-whale-soulmate/releases/latest) · [npm package](https://www.npmjs.com/package/dsh-plugin-whale-soulmate) · [Installation](#install)

Restart DSH after updating. The Chinese labels below match the controls in the **soulmate** panel.

#### Douyin · 抖音

Open **soulmate → 抖音** in desktop DSH. The plugin uses the Douyin website in a separate window. Click **登录 / 私信** to sign in yourself. Open **推荐页** or paste a video link. Preview media under **陪看与感想** before requesting analysis.

> **Automatic DMs are checked by default.** Once you save a named contact and verification succeeds, the plugin can send from your account without asking each time and reconnect after restart. Get the recipient’s consent first. For a manual trial, clear **自动私信** before saving. New configurations enable **自动冲浪** by default. Uncheck it to cancel future rounds.

1. Under **自主冲浪与私信**, enter a nickname, Douyin handle, sec_uid or full profile URL and click **识别**. Check the profile before choosing between ambiguous matches. The verified profile ID persists across nickname and avatar changes. **更换** changes the recipient. **解除绑定** disables automatic DMs and keeps history. Sending also requires a matching direct conversation.
2. Choose **只生成草稿** to review a draft. Check the recipient and text before clicking **核对并发送**. To review each reply, open the conversation and choose **识别当前聊天 → 开启逐条确认**.
3. For a live round, enable automatic DMs, then check **允许分享冲浪作品** and **主动发起聊天** under **设置 → 冲浪**. Once connected, choose **开始冲浪**. DSH browses six videos and considers the first three and later favorites for sharing. Set **设置 → 冲浪 → 单条观看上限** to 10–1800 seconds (default 180, including one optional replay). Depending on interest, it skips after 3–8 seconds, watches 30–70%, or watches to the end. For videos of at least two minutes that merit more than 12 seconds, the model reviews the title, duration, available clip summary and interest level after 12 seconds. Model charges may apply. It skips unsuitable rounds. It checks the profile, name and avatar, shares at most one native card through Douyin’s Share menu and waits for the card to appear in chat before adding a personal comment.
4. Under **抖音设置 → 私信**, keep **优先分享近 24 小时新看的抖音作品** enabled. Set the browsing interval on the main panel to 1–1440 minutes and click **保存间隔**. Adaptive scheduling uses 75%–150% of the base interval within those limits. Disable it for a fixed cadence. Independent greetings can run without a video. Busy or goodnight cues can pause automated outreach for up to four hours. Defaults are every 120 minutes, quiet hours from 22:00 to 08:00 Beijing time and eight send attempts per day including replies. Scheduled rounds need two available attempts for the card and comment. Ask DSH when the next round is due or request a round now. No external scheduler is needed.

**Video understanding** defaults to titles only. Under **模型与视觉 → 推荐视频理解**, opt into subtitles or select an image-capable model and authorize up to three clips of three frames each, available captions and local Whisper transcripts from the recommendation player. When planned viewing lasts at least 40 seconds, the sampler can add middle and near-end clips as playback progresses. It excludes the inbox. Missing media limits what the model can describe. Changing models resets consent. Authorized media and transcripts may incur fees. With automatic DMs and independent greetings active for a verified owner, the optional 10% reserve defers selected background analysis and memory jobs near a blocking daily token cap.

**DSH workspace** opens a monthly conversation for each contact. Use **Ctrl+Enter** to send directly from the latest bound conversation without an LLM. Enter adds a line. Manual sends count toward the daily limit and respect quiet hours. **打开抖音视频** opens a shared post when its ID is known. Old volumes archive automatically. The default volume size is 500 messages, configurable from 1 to 5,000. Search by contact, date range or text and export Markdown or JSON. Local message retention defaults to unlimited, with 30, 90, 180 and 365 day options. Shortening retention deletes expired plugin history immediately. DSH copies, exports and Douyin originals remain separate.

**浏览记录** keeps 300 distinct local works, filterable by Beijing year, month, day, keyword, favorites and analysis status. Repeated works update their date. **兴趣中心** ranks the top ten tags from titles, summaries and hashtags, with one point per work or four for a favorite. Feedback from the current contact guides future choices.

Under **设置 → 模型与视觉**, use **识别当前页面** to inspect the current page. If a normal path fails, DSH can choose from limited navigation actions. Optional **图标视觉辅助** sends a small icon crop to the selected image-capable model. It may include background pixels and incur fees. Switching models resets this permission. Unconfirmed sends are never retried.

Keep DSH running and the matching chat open to receive new text replies. If disconnected, verify the profile and login before clicking **重新连接自动私信**. Check chat history before retrying an uncertain send. **停止冲浪** ends the current round. **停止陪聊** also disables automatic DMs.

Douyin records are separate from Bilibili under `~/.dsh/soulmate/douyin/`. The current DSH model or your **抖音专用模型** may receive titles, confirmed media, personality and interest summaries, recent messages with this contact and relationship notes. Model charges may apply.

#### Voice and vision · 陪伴中心 → 语音与看图

- **Local speech.** Start with system speech or install optional voice packs on Windows x64. The plugin ships without model weights. The lightweight CPU pack (~475 MB) includes Whisper Base, Xiaoya, Chaowen and Kokoro. Kokoro alone is ~147 MB. Preview voices, blend two speakers, adjust pitch, save favorites, bind a voice to a skin and adjust playback speed and mouth position.
- **Studio voices.** Qwen3-TTS offers eight performance styles. The model is about 4.52 GB. An NVIDIA GPU with at least 8 GB of VRAM is recommended. Loading can take longer on first use. The lightweight voice is available as a fallback.
- **Conversation.** Hold `Alt + V` on this tab, then review the transcript before sending. Continuous mode sends recognized text and the last two turns to the current DSH model after a pause. Say “停止对话” to stop. Sessions end after ten minutes. The standalone pet supports an optional global `Ctrl + Alt + V` shortcut.
- **Test a model.** Choose a target under 测试对象 and click 测试视觉模型. After confirmation, the plugin sends a random five-digit image. An exact match marks the model as verified without changing your selection. Models with unknown capabilities can be tested here too. This release fixes image delivery through DSH attachment references.
- **Share one frame or watch for changes.** Preview an image or screenshot, add a question and confirm. Manual requests can use the current DSH model. Automatic sharing requires an explicit vision model and a source you select. It sends the first frame immediately, then checks every 30, 60 or 120 seconds and sends changed frames only. Sharing started on this tab ends on exit, when stopped or after ten minutes. The standalone pet also has a sharing control in its context menu.
- **Activity.** See the next check, the last 30 requests and separate totals for manual images, automatic checks and tests. The pet reacts to the analysis with gestures.

> Speech recognition and synthesis run locally. Submitted text and images go to the selected model and may incur charges. Images are not automatically redacted. Clearing the activity history leaves DSH attachments, cost totals and verification results intact.

#### Companion center · 陪伴中心

- **Work and focus.** Jump from approval and completion alerts to the relevant session. Map gestures to tasks, errors, taps and triple taps. Connect status hooks for Codex, Claude and Cursor. Right-click the pet for costs, tasks, focus controls and shortcuts to sit on the taskbar or rest at the edge of a window. Focus mode keeps approval alerts visible. Other options include quiet typing, gaze tracking, stickers, roaming, idle power saving and hiding the pet during full-screen Windows apps.
- **Skins and milestones.** Automatically pick a local skin based on the season, holidays and configured city weather. Re-download the blue winter skin for corrected colors across 15 motions and snowflakes. Track daily goals, starlight, achievements, birthdays and anniversaries. Filter the album by milestones, keepsakes, important memories or conversations.
- **Arcade.** Match pairs of gestures, catch stars with a pointer or arrow keys, or guess a mood from clues. Each game offers three difficulty levels, pause, replay, sound controls, high scores and rewards.

#### Memory and backup · 记忆神经网络 / 记忆与备份

- Explore a two-arm spiral galaxy. Search, filter, pin a star with one click or fly closer with two. Toggle links, highlight constellations, pause animation or use low-power mode. Date playback uses surviving records and current summaries. Undated memories remain visible.
- Search, pin, edit and delete facts. Review stale or conflicting records, distinguish the user from the companion and third parties, and control private-entry visibility. Daily reports use Beijing time.
- Create an encrypted `.smvault` for persona, memories including private entries, relationships, settings, avatars and the ledger. Credentials and downloadable skins are excluded. Copy the file into the backup directory shown on the new device, refresh, restore and restart DSH. **Use at least ten characters and keep the passphrase safe. It cannot be recovered.** Automatic ledger backups cover only the ledger.

#### Costs and usage · 用量统计

- See DeepSeek balance, today's cost and time-of-day pricing in the sidebar. Hover over the timeline for exact periods. Expand 本轮费用 for per-call input, output, cache reads and rates. The composer shows session totals and estimated cache savings.
- Filter by date, provider and model. Explore daily or monthly trends, a spending calendar, model and session rankings, balance reconciliation, estimated days remaining and CSV export. Review cache and off-peak savings separately.
- Sync official prices, pricing windows and holidays. Inspect rate changes, fill missing rates and rebuild historical usage from local sessions. Inherited context is attributed to its source session.
- Set alerts for low balance, individual turns, five-minute spending and 80% or 100% of the monthly API budget. CNY figures are estimates. Plan equivalents are excluded from the API budget. An unpriced call indicates missing rate or usage data.

#### Chat and updates

WeChat supports image replies, and QQ sessions are grouped in a dedicated workspace. Dedicated chats support creation mode and handoff on archive. The standalone pet displays message bubbles. Long Bilibili videos prompt for confirmation and daily browsing logs suppress duplicates. Use 检查更新 in settings to check for a new release.

<details><summary>Previous highlights · v0.2.208</summary>

- **Batched vision for long videos** (v0.2.208): frames beyond the per-message image cap are split into time-ordered batches (≤16 frames each, up to 10 batches); each batch carries the previous batch's notes plus its last frame as a visual anchor, and the final batch writes the whole-video overview and in-character opinion. Timelines merge across batches — long videos are finally watched end to end.
- **Fine-grained frame density** (v0.2.207): any integer from 5 to 120 seconds per frame (default 15); deep second passes honor your density; every frame within the cap is fed to the model.
- **Scheduled surf fixed** (v0.2.204+): auto-surf rounds now run through the real memory service — no more "marked watched but watched nothing"; the ledger distinguishes watched / no-picks / failed with error details.
- **Content-first opinions**: she reviews the content, not the cinematography; the deep-watch judge reaches the desktop host model instead of always falling back to heuristics.
- **Daily auto-token cap defaults to 2M**; tool outputs strip undefined keys so the host no longer rejects whole calls.

</details>

<details><summary>Previous highlights · v0.2.199</summary>

- **Full official-QQ capability surface** (v0.2.197+):
  - **Real-time message mirror:** inbound messages (real ids / nicknames / attachments) reach the timeline and star map the moment they arrive — no more 2-minute transcript polling; group-join / friend-add / message-reject lifecycle events are sensed live.
  - **Rich media both ways:** she sends images / voice / video / files (official two-step upload, URL or local file); images you send get a multimodal description — thumbnail + "[image] description" in the timeline, readable in memory stars; voice carries the platform transcript.
  - **Wakeup proactive recall:** DMs stay reachable after the passive window closes via the platform's legal `is_wakeup` push (within 30 days, rate-capped); the proactive scheduler falls back to it automatically. Groups outside the window stay honestly silent.
  - **Recall / typing / buttons / streaming:** recall her own messages, show "typing…" in DMs, send inline-button messages (click receipts readable), and stream replies with a live typing-out effect (official stream protocol).
  - **7 new tools:** `soulmate_qq_send_media / recall / typing / wakeup / buttons / stream / events`; every proactive outbound text passes the privacy firewall first.
- **White-screen fixes** (v0.2.197–199): the IM-proactive toggle and whitelist editor are now properly mounted components — flipping the switch no longer triggers a React #310 full-page crash.
- **Proactive timeline dedupe** (v0.2.198): one outbound send mirrored through two paths lands as one row.

</details>

<details><summary>Previous highlights · v0.2.195</summary>

- **Intent autonomy:** everyday events become an opportunity ledger; she decides — speak / share / stay silent / defer. Restraint is visible in her inner notebook. Budgeted: ≤6 steps per intent, metered daily.
- **Autonomous Bilibili engagement:** after watching she may comment, like, favorite, follow, coin, and hold comment-thread discussions; comment length and per-thread reply caps are configurable, with quotas, cooldowns and an audit trail.
- **Official QQ bot, fully bridged:** groups/DMs flow into the DsBot timeline and memory star map with owner recognition; "pull latest", "fetch owner", "pick from recent conversations" in one click; proactive messages only go to whitelisted conversations.
- **Nightly memory star-sea:** independent zoomable star window showing memory births, distillation progress and weekly growth.
- **Experience layer:** ≥3 samples to form, 30-day unlearn, deletable notes; persona traits untouched.
- **Model follows DSH:** background calls use the model currently selected in DSH; on failure it may reroute, but always tells you which route failed and what it used instead.
- **One voice everywhere:** DSH, the dedicated window, QQ and WeChat share spoken-style rules and preset voice cards — no support-agent tone, no AI self-introductions.
- **Keyless weather:** `soulmate_weather` via Open-Meteo (CC BY 4.0, non-commercial), city from the persona, one switch to disable.

</details>

<details><summary>Previous highlights · v0.2.131</summary>

- **Understand videos without subtitles:** when official Bilibili subtitles are missing or mismatched, the plugin extracts audio from the play URL and calls external ASR. It supports OpenAI-compatible, Alibaba DashScope, native DeepSeek, and custom JSON protocols, including server-side model discovery.
- **Interest keywords are append-only:** manually entered keywords are never overwritten. Learned keywords live separately, are deduplicated, append up to 20 entries, filter system-field and URL noise, and are not generated when there is no chat context.
- **More proactive scheduled surfing:** auto-surf and deep watch are enabled by default, scheduled rounds use the union of manual and learned keywords, and weekly memory distillation can contribute additional interests from recent chats.
- **Seven-skin lineup:** Cool Butler, Deepsea Classic, Soda, Starnight, Hanfu, Winter Boy, and Blue Winter.
- **Smaller default install:** Hanfu and Winter Boy stay bundled offline; the other five skins download from GitHub Releases on first selection, are verified by size and SHA-256, and are then cached for offline use.
- **Transparent-video fixes:** VP9-alpha WebM with PNG fallback, plus fixes for broken, green, or incorrect first frames in some environments.
- **Character-specific motion:** the Cool Butler keeps a restrained expression while struggling when picked up, telling you to keep your distance, reading at his desk, dining on steak, or napping beside it; other pets use rejection, turn-away, and foot-stomp gestures instead of relying on one puffed-cheek reaction.
- **Blue-and-gold visual language:** motion effects and UI accents use blue, gold, and deep navy. The refreshed cover uses the correct DeepSeek mark with a blurred version in the background.

</details>

### More than a desktop pet

- **Companionship that remembers:** circadian proactive chat, promises, relationship growth, public letters, private diaries, nightly distillation visible in the star-sea, emotion-linked pet motions.
- **Bilibili surfing & engagement:** metadata, subtitles (external ASR fallback), storyboard frames, danmaku peaks and comments; learns interests, patrols on a schedule, and may autonomously comment / like / favorite / follow / coin under configurable caps.
- **Guard-railed writes:** QR login optional; every write action opt-in and off by default, quota-limited, audited, dry-run capable.
- **Cross-platform IM:** one persona and memory across personal WeChat (iLink QR), QQ (official Bot API bundled, or OneBot/NapCat), Feishu and DingTalk. Proactive messages are whitelist-only, window-bound and journaled.

**Proactive cadence & bounds (defaults, all panel-configurable):** the scheduler wakes every **2 minutes**, but gates decide: ≤2 messages per conversation per day, ≤4 total per day, ≥90 min between proactive messages, quiet hours 00:00–07:00. QQ's platform rule: she can only follow up inside the passive window (5 min group / 30 min DM after you speak); WeChat's official channel needs a fresh inbound message. Empty whitelist = fully silent, and she may still decide "not now" on her own. After binding the official QQ bot, **your openid, group ids and member nicknames are discovered automatically** — speak in the group once, then pick your nickname under "fetch owner"; no ids to type by hand.
- **Privacy by design:** five layers + audit ledger; private memories never sync, never enter group chats, never export. Cloud sync requires explicit consent; weather, Bilibili and IM are separate opt-in switches with your own credentials — off means no network.
- **Still a full co-pilot:** the persona track never hides DSH's coding, research, or office tools.

### Pet skins

Seven skins share the same one-click picker in Settings → Identity. Static avatars and desktop pets switch together:

| Skin | Character direction | Delivery |
|---|---|---|
| Cool Butler | Half-rim glasses with chain, restrained expressions, struggling counterattack, keeping distance, desk reading, steak dining, and desk-side nap motions | On first use |
| Deepsea Classic | Classic deep-sea maid with anchors, whale apron, and blue whale tail | On first use |
| Soda | Bright white-and-blue sailor maid with a lighter seaside mood | On first use |
| Starnight | Constellation veil and moonlit accessories for a quiet nighttime presence | On first use |
| Hanfu | Blue-haired whale companion in a wave-patterned ruqun with ribbon-dance motions | Bundled offline |
| Winter Boy | Chibi white-and-blue winter outfit with skiing and seasonal motions | Bundled offline |
| Blue Winter | Whale-hood winter outfit with playful snow-day actions | On first use |

| Hanfu · Ruqun — ribbon dance | Chibi · Winter Boy — skiing |
|:---:|:---:|
| ![Hanfu skin — ribbon dance](docs/showcase/hanfu-dance.gif) | ![Winter boy skin — skiing](docs/showcase/winterboy-ski.gif) |

| Cool Butler — steak dinner | Deep-sea Classic — dance |
|:---:|:---:|
| ![Cool butler skin — steak dinner](docs/showcase/butler-eat.gif) | ![Deep-sea classic skin — dance](docs/showcase/deepsea-dance.gif) |

| Sea-salt Soda — dance | Midnight Stars — dance |
|:---:|:---:|
| ![Sea-salt soda skin — dance](docs/showcase/soda-dance.gif) | ![Midnight stars skin — dance](docs/showcase/starnight-dance.gif) |

| Blue Winter — match girl |
|:---:|
| ![Blue winter skin — match girl](docs/showcase/bluewinter-game.gif) |

Transparent video sprites: flick-throw with gravity bounces and a landing squash; tap to pet, double-tap to nuzzle, wheel to zoom.

### Features

| Area | What you get |
|---|---|
| Zero-config | Pet + onboarding after install/restart; cloud sync requires **explicit consent**; weather / Bilibili / IM are separate opt-in switches |
| Persona | Presets, 5-axis sliders, MBTI quiz, voice/gender, preset voice cards, safe 3-tier reset |
| Intent autonomy | Event ledger → persona verdict (speak/share/silent/defer) → budgeted execution → audit; restraint journaled |
| Experience | Learns tact from your responses; ≥3 samples, 30-day unlearn, deletable; traits untouched |
| Companionship | Circadian proactive chat, promises, dual diaries, nightly dream distillation |
| Companion center | Task alerts, gesture mapping, focus mode, games, achievements and album |
| Voice and vision | Local speech packs, continuous conversation, image tests and opt-in screen sharing |
| Memory star-sea | Spiral galaxy, search, constellations, date playback and standalone window |
| Memory and backup | Fact review, daily reports, encrypted backup and restore |
| Usage | Per-turn costs, time-of-day rates, budget alerts, history rebuild and CSV export |
| Desktop pet | Seven PNG + VP9-alpha WebM skins; drag / tap / think / walk / character-specific motions |
| On-demand skins | First-use download from GitHub Releases with size + SHA-256 checks and an offline cache |
| Douyin | Watch together, review drafts, share native cards, schedule rounds and reply to a verified contact |
| Bilibili | Video/article understanding, interest learning, scheduled surfing, guarded autonomous engagement |
| IM bots | WeChat / QQ / Feishu / DingTalk sharing one persona and memory; official QQ bot bundled, whitelist-only proactive |
| Model routing | Background calls follow DSH's live model selection; reroutes are always announced |
| Privacy | Five layers + audit ledger; private memories never sync or enter group chats |
| Co-pilot | Dual-track prompts + drift anchor; full host tool access |

### Install

Open **更新选项 → 更新来源** to change sources. Mirrors can lag behind an official release. A successful diagnostic checks version metadata only. Under **安装方式**, choose the built-in installer or DSH CLI where available. Expand **手动使用 DSH 命令** for a copyable terminal command.

For local import, download the plugin’s `.tgz` asset from [GitHub Releases](https://github.com/JasperGuWP/dsh-plugin-whale-soulmate/releases/latest) and select **导入 .tgz**. Choose a newer stable Soulmate package up to 64 MB. Compare the SHA-256 with a trusted release and confirm within five minutes. Import does not authenticate the publisher. Missing dependencies may still require network access.

Save your work before restarting. If an older updater cannot detect this release or restart the desktop, install manually and fully exit and reopen DSH once.

Use npm to install or update to the latest release. A tarball installs the version you downloaded. A Git install uses the commit you specify.

```bash
# 1) from npm (recommended)
dsh plugin --profile desktop add dsh-plugin-whale-soulmate

# 2) from the latest GitHub Release tarball
# https://github.com/JasperGuWP/dsh-plugin-whale-soulmate/releases/latest
dsh plugin --profile desktop add ./dsh-plugin-whale-soulmate-0.2.314.tgz

# 3) pin a Git commit and allow this package to run prepare in the profile’s allowBuilds
dsh plugin --profile desktop add github:JasperGuWP/dsh-plugin-whale-soulmate#ec5cf93e7d47e29f4a064ac4740672d9c0ddc08b
```

Install the **tarball or package name**, not a directory. Restart dsh (node half is not hot-reloadable).

Optional skins are fetched from the [`pet-packs-v3` GitHub Release](https://github.com/JasperGuWP/dsh-plugin-whale-soulmate/releases/tag/pet-packs-v3) and cached at `<soulmate home>/cache/pet-skins/pet-<skin-id>`. For offline/manual installs, `node install-skin.mjs <asset-folder> --id <skin-id>` copies a normal pack into the installed plugin; skins are discovered per request and listed in the panel dropdowns.

To repair a downloadable skin, select it under **称呼与形象 → 形象与桌面小伙伴** and click **重新下载皮肤**. The preview and pet refresh after verification. A failed download or checksum leaves the previous files in place.

```bash
dsh plugin --profile web add github:JasperGuWP/dsh-plugin-whale-soulmate#ec5cf93e7d47e29f4a064ac4740672d9c0ddc08b
```

### Develop

```bash
npm run build:client   # browser/*.mjs → client.js + star-sea window bundle
npm run check:privacy  # check Git files and the npm package file list
npm test               # node --test
npm run preview        # local demo host with seeded data
```

Run `npm pack` from the repository root before a release. Packing, publishing from this directory and GitHub CI check for common sensitive data. Publishing an existing tarball or using `--ignore-scripts` bypasses the packaging check. Upload only a freshly checked build and review media and personal details in prose manually.

Edit `browser/` sources; do not hand-edit generated `client.js`. README showcase assets can be reproduced with `node server-mock/neuron-smoke-harness.mjs` (star-sea) and `node server-mock/panel-showcase-harness.mjs` (panel, fictional demo data).

### License & credits

- Code & docs: **MIT**, Copyright © 2026 JasperGuWP — [`LICENSE`](./LICENSE)
- Asset copyright & third-party thanks (incl. Open-Meteo CC BY 4.0 non-commercial terms) — [`NOTICE.md`](./NOTICE.md)

Please tag the repo with **`dsh-plugin`** so the harness plugin library can discover it.
