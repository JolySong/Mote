# Continuwuity Web

一款面向 **Continuwuity** 及标准 **Matrix** Homeserver 的现代卡片式轻量 Web 聊天客户端，基于 React 19、TypeScript、Tailwind CSS v4 与 Matrix 官方 Rust/WASM 端到端加密引擎构建，专注高颜值桌面级交互与极致流畅性能。

---

## 核心特性

### 1. 完整的 Matrix 实时通信体验
- **自动服务发现与认证**：支持 `.well-known/matrix/client` 自动发现、密码登录、UIAA 注册流程探测（支持开放注册及注册令牌 `m.login.registration_token`）以及 `whoami` 会话校验。
- **高效实时同步**：基于 Matrix Client-Server v3 `/sync` 长轮询，支持房间成员懒加载、历史消息分页拉取、输入状态（Typing）、已读回执（Read Receipts）、未读计数红点与 `@提及` 高亮。
- **房间与联系人管理**：支持创建加密/非加密房间、通过房间 ID 或别名加入房间、邀请用户、目录搜索、处理房间邀请以及查看房间详情面板。

### 2. 原生端到端加密（E2EE）
- **官方 Rust WASM 加密核心**：深度集成 `@matrix-org/matrix-sdk-crypto-wasm`，完整实现 Olm/Megolm 会话管理、设备密钥上传与同步、密钥交换（to-device）及实时/历史密文加解密。
- **本地加密密钥库**：基于浏览器 IndexedDB 按 `Homeserver + UserID + DeviceID` 隔离持久化本地密钥状态，支持查看本机设备加密指纹。
- **加密媒体附件**：在开启 E2EE 的房间中自动采用 Matrix 规范的 AES-CTR + SHA-256 客户端加密上传与按需解密预览，确保媒体内容全程加密传输。

### 3. 富媒体与现代聊天交互
- **多方式媒体发送**：支持文件选择、拖拽上传及剪贴板直接粘贴图片/文件，支持图片高清灯箱预览（Lightbox）与视频/音频/文件卡片展示。
- **高效消息交互**：支持引用回复、`@成员` 自动补全、消息右键快捷操作菜单（全局禁用浏览器默认右键以获得类原生桌面体验）、自适应超长文本换行及发送者头像展示。

### 4. 个性化设置与跨平台通知
- **系统级新消息通知**：个人中心内置通知开关，兼容 **Windows** 与 **macOS** 桌面浏览器系统通知，后台或非当前房间收到新消息时精准推送，点击通知可快速跳转对应房间。
- **外观与阅读偏好**：内置深色/浅色主题、多套主题强调色板、正文字体大小调节（小 / 标准 / 大 / 特大）以及**简体中文 / English** 双语无缝切换。

### 5. 极致性能优化架构
- **按需懒加载与分包**：主界面、登录页、各类弹窗及体积较大的 Matrix Crypto WASM 模块均采用动态导入与独立分包，大幅降低首屏加载体积。
- **细粒度渲染与结构共享**：
  - 拆分低频会话上下文与高频房间状态，避免无关组件重渲染；
  - `/sync` 增量合并实现惰性结构共享，无实质变更时不破坏对象引用；
  - 消息卡片、列表项、头像与媒体组件全面采用 `React.memo` 与 CSS `content-visibility: auto`，保障长会话滚动如丝顺滑；
  - 媒体资源支持同步首帧 LRU 缓存命中，杜绝头像与图片闪烁。

---

## 技术栈

- **框架与语言**：React 19、TypeScript、Vite 8
- **样式与动效**：Tailwind CSS v4、Lucide Icons、Motion
- **加密引擎**：`@matrix-org/matrix-sdk-crypto-wasm`（Matrix 官方 Rust WASM 加密 SDK）
- **协议标准**：Matrix Client-Server API v3（含 Authenticated Media、E2EE Megolm v1、Account Data）

---

## 目录结构

```text
├── index.html                  # 应用入口 HTML
├── vite.config.ts              # Vite 构建与分包配置（含 WASM 与手动分块）
├── tsconfig.json               # TypeScript 配置
└── src/
    ├── App.tsx                 # 根组件与路由级懒加载
    ├── main.tsx                # 应用挂载入口
    ├── index.css               # Tailwind CSS 全局样式与主题变量
    ├── api/
    │   └── matrix/
    │       ├── client.ts       # Matrix Client-Server v3 HTTP API 封装
    │       ├── crypto.ts       # Matrix Rust/WASM OlmMachine 与加密媒体实现
    │       ├── media.ts        # 鉴权媒体请求与 LRU 内存缓存
    │       ├── sync.ts         # /sync 增量合并与惰性结构共享逻辑
    │       └── wellKnown.ts    # Homeserver .well-known 自动发现
    ├── components/
    │   ├── auth/               # 登录界面
    │   ├── chat/               # 聊天时间线、消息卡片、输入框、媒体渲染器等
    │   ├── common/             # 通用组件（头像等）
    │   ├── layout/             # 应用主框架、侧边栏、房间列表项
    │   └── modals/             # 个人中心、房间详情、加入/创建房间、邀请、注册、灯箱
    ├── hooks/                  # 鉴权媒体加载、自动滚动、媒体上传、输入状态 Hook
    ├── i18n/                   # 简体中文与英文国际化词典及上下文
    ├── store/                  # 全局聊天状态管理与主题/字号状态管理
    ├── types/                  # Matrix 协议与业务类型定义
    └── utils/                  # 强调色调色板与跨平台浏览器通知工具
```

---

## 快速开始

### 环境要求
- Node.js >= 20（或 Bun）
- 可访问的 Continuwuity 或任意标准 Matrix Homeserver（需正确配置 CORS）

### 安装依赖

```bash
npm install
```

### 启动本地开发服务器

```bash
npm run dev
```

开发服务器默认监听 `http://localhost:3000`。

### 类型检查与生产构建

```bash
# TypeScript 静态类型检查
npm run lint

# 生产环境打包构建
npm run build

# 本地预览生产构建产物
npm run preview
```

---

## Homeserver 与加密说明

1. **CORS 配置**：由于客户端直接从浏览器请求 Matrix Homeserver，请确保服务端已正确返回 Matrix 规范的 CORS 响应头（Continuwuity 默认支持）。
2. **认证媒体接口**：客户端优先兼容 Matrix v1.11+ Authenticated Media（`/_matrix/client/v1/media/*`），并在必要时自动兼容旧版媒体端点。
3. **浏览器环境**：端到端加密依赖 WebAssembly、Web Crypto API 及 IndexedDB，建议使用现代桌面浏览器（Chrome / Edge / Safari / Firefox 最新版），并在 HTTPS 或 `localhost` 环境下访问以完整启用 E2EE 与系统桌面通知功能。
