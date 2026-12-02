export interface TranslationDictionary {
  common: {
    appName: string;
    cancel: string;
    confirm: string;
    close: string;
    retry: string;
    remove: string;
    copy: string;
    copied: string;
    download: string;
    openExternal: string;
    loading: string;
    unknownUser: string;
    you: string;
    unnamedRoom: string;
    back: string;
  };
  theme: {
    label: string;
    system: string;
    light: string;
    dark: string;
  };
  locale: {
    label: string;
    zhCN: string;
    en: string;
  };
  auth: {
    title: string;
    subtitle: string;
    homeserverLabel: string;
    homeserverPlaceholder: string;
    homeserverHint: string;
    discoverButton: string;
    discovering: string;
    discoveredViaWellKnown: string;
    discoveredDirect: string;
    serverVersions: string;
    tabPassword: string;
    tabToken: string;
    usernameLabel: string;
    usernamePlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    accessTokenLabel: string;
    accessTokenPlaceholder: string;
    accessTokenHint: string;
    signIn: string;
    signingIn: string;
    signOut: string;
    sessionRestoring: string;
    protocolNoticeTitle: string;
    protocolNoticeBody: string;
    featureSyncTitle: string;
    featureSyncDesc: string;
    featureMediaTitle: string;
    featureMediaDesc: string;
    featureE2eeTitle: string;
    featureE2eeDesc: string;
    errorEmptyServer: string;
    errorEmptyCredentials: string;
    errorEmptyToken: string;
    errorCorsOrNetwork: string;
  };
  sidebar: {
    searchPlaceholder: string;
    filterAll: string;
    filterDirect: string;
    filterRooms: string;
    filterUnread: string;
    invitesHeader: string;
    acceptInvite: string;
    declineInvite: string;
    invitedBy: string;
    newRoom: string;
    emptyRoomsTitle: string;
    emptyRoomsDesc: string;
    emptySearchTitle: string;
    emptySearchDesc: string;
    encryptedPreview: string;
    mediaImagePreview: string;
    mediaVideoPreview: string;
    mediaAudioPreview: string;
    mediaFilePreview: string;
    noMessagesYet: string;
  };
  sync: {
    connecting: string;
    connected: string;
    reconnecting: string;
    error: string;
    reconnectNow: string;
    bannerReconnecting: string;
    bannerError: string;
  };
  chat: {
    selectRoomTitle: string;
    selectRoomDesc: string;
    membersCount: string;
    encryptedRoom: string;
    unencryptedRoom: string;
    roomDetails: string;
    loadEarlier: string;
    loadingEarlier: string;
    beginningOfHistory: string;
    emptyTimelineTitle: string;
    emptyTimelineDesc: string;
    scrollToLatest: string;
    replyAction: string;
    replyingTo: string;
    originalMessageUnavailable: string;
    showMore: string;
    showLess: string;
    linkPreviewLabel: string;
    statusSending: string;
    statusUploading: string;
    statusFailed: string;
    readBySingle: string;
    readByMultiple: string;
    typingSingle: string;
    typingTwo: string;
    typingMany: string;
    messageRedacted: string;
    encryptedFallbackTitle: string;
    encryptedFallbackDesc: string;
    encryptedAlgorithmLabel: string;
    encryptedDeviceLabel: string;
  };
  composer: {
    placeholder: string;
    placeholderEncrypted: string;
    send: string;
    attachFiles: string;
    pasteHint: string;
    dropTitle: string;
    dropSubtitle: string;
    dropLimitHint: string;
    fileTooLarge: string;
    fileTypeUnsupported: string;
    tooManyAttachments: string;
    attachmentCount: string;
    captionPlaceholder: string;
  };
  media: {
    loadingMedia: string;
    mediaError: string;
    lightboxZoomIn: string;
    lightboxZoomOut: string;
    lightboxReset: string;
    videoUnsupported: string;
    downloadFile: string;
  };
  inspector: {
    title: string;
    aboutSection: string;
    roomIdLabel: string;
    aliasLabel: string;
    topicLabel: string;
    noTopic: string;
    encryptionSection: string;
    encryptionEnabled: string;
    encryptionDisabled: string;
    algorithmLabel: string;
    deviceIdLabel: string;
    keyStatusLabel: string;
    keyStatusWebFallback: string;
    keyStatusNotice: string;
    membersSection: string;
    leaveRoom: string;
    leaveConfirm: string;
  };
  roomModal: {
    title: string;
    tabJoin: string;
    tabCreate: string;
    joinInputLabel: string;
    joinInputPlaceholder: string;
    joinButton: string;
    joining: string;
    createNameLabel: string;
    createNamePlaceholder: string;
    createTopicLabel: string;
    createTopicPlaceholder: string;
    createPrivateLabel: string;
    createButton: string;
    creating: string;
  };
  time: {
    today: string;
    yesterday: string;
  };
}

export const zhCN: TranslationDictionary = {
  common: {
    appName: 'Continuwuity',
    cancel: '取消',
    confirm: '确认',
    close: '关闭',
    retry: '重试',
    remove: '移除',
    copy: '复制',
    copied: '已复制',
    download: '下载',
    openExternal: '打开链接',
    loading: '加载中…',
    unknownUser: '未知用户',
    you: '我',
    unnamedRoom: '未命名房间',
    back: '返回列表',
  },
  theme: {
    label: '主题外观',
    system: '跟随系统',
    light: '浅色',
    dark: '深色',
  },
  locale: {
    label: '界面语言',
    zhCN: '中文',
    en: 'EN',
  },
  auth: {
    title: '连接到 Continuwuity 节点',
    subtitle: '支持标准 Matrix Client-Server API 与 .well-known 自动发现，所有会话凭证仅保存在当前浏览器本地。',
    homeserverLabel: 'Homeserver 地址或域名',
    homeserverPlaceholder: '例如 matrix.example.org 或 https://chat.domain.tld',
    homeserverHint: '输入域名将自动探测 /.well-known/matrix/client，也可填写完整 URL。',
    discoverButton: '探测节点',
    discovering: '探测中…',
    discoveredViaWellKnown: '已通过 .well-known 发现节点',
    discoveredDirect: '已直连 Matrix API 节点',
    serverVersions: '支持协议版本',
    tabPassword: '账号密码登录',
    tabToken: 'Access Token 登录',
    usernameLabel: '用户名或完整 Matrix ID',
    usernamePlaceholder: 'alice 或 @alice:example.org',
    passwordLabel: '密码',
    passwordPlaceholder: '输入账户密码',
    accessTokenLabel: 'Access Token',
    accessTokenPlaceholder: 'syt_... 或 Continuwuity 颁发的访问令牌',
    accessTokenHint: '适用于已启用 SSO/OIDC 或需要复用现有设备令牌的 Continuwuity 账号。',
    signIn: '登录并开始同步',
    signingIn: '正在验证身份…',
    signOut: '退出登录',
    sessionRestoring: '正在恢复上次会话并校验凭证…',
    protocolNoticeTitle: '为 Continuwuity 与标准 Matrix 协议设计',
    protocolNoticeBody: '原生对接 /sync 长轮询增量同步、已读回执、输入状态、Authenticated Media 与剪贴板/拖拽上传。',
    featureSyncTitle: '实时增量同步',
    featureSyncDesc: '基于 /sync 长轮询自动断线重连，即时呈现消息卡片、输入提示与已读回执。',
    featureMediaTitle: '剪贴板与拖拽上传',
    featureMediaDesc: '支持截图直接粘贴与多文件拖拽，实时进度反馈、灯箱预览与视频内嵌播放。',
    featureE2eeTitle: '透明的加密状态提示',
    featureE2eeDesc: '清晰标示房间加密算法与当前 Web 设备密钥状态，无法解密时提供降级说明。',
    errorEmptyServer: '请先输入有效的 Homeserver 域名或地址。',
    errorEmptyCredentials: '请输入用户名和密码。',
    errorEmptyToken: '请输入有效的 Access Token。',
    errorCorsOrNetwork: '无法连接到该节点，请检查地址是否正确以及服务端是否已开启 CORS。',
  },
  sidebar: {
    searchPlaceholder: '搜索房间名称、别名或主题…',
    filterAll: '全部',
    filterDirect: '私聊',
    filterRooms: '群组',
    filterUnread: '未读',
    invitesHeader: '待处理邀请',
    acceptInvite: '接受',
    declineInvite: '拒绝',
    invitedBy: '来自',
    newRoom: '加入 / 创建',
    emptyRoomsTitle: '暂无已加入的房间',
    emptyRoomsDesc: '点击上方“加入 / 创建”输入房间别名，或等待他人邀请你进入对话。',
    emptySearchTitle: '未找到匹配的房间',
    emptySearchDesc: '尝试更换关键词或切换筛选分组。',
    encryptedPreview: '加密消息（需已验证设备密钥）',
    mediaImagePreview: '[图片]',
    mediaVideoPreview: '[视频]',
    mediaAudioPreview: '[音频]',
    mediaFilePreview: '[文件]',
    noMessagesYet: '暂无消息',
  },
  sync: {
    connecting: '正在同步…',
    connected: '实时同步中',
    reconnecting: '断线重连中…',
    error: '同步连接中断',
    reconnectNow: '立即重连',
    bannerReconnecting: '与 Homeserver 的 /sync 长连接暂时中断，正在自动重试…',
    bannerError: '无法接收实时消息，请检查网络连接或手动重连。',
  },
  chat: {
    selectRoomTitle: '选择一个对话开始交流',
    selectRoomDesc: '从左侧房间列表选择会话，或创建/加入一个新的 Matrix 房间。',
    membersCount: '{count} 位成员',
    encryptedRoom: '端到端加密房间',
    unencryptedRoom: '标准明文房间',
    roomDetails: '房间详情',
    loadEarlier: '加载更早的消息',
    loadingEarlier: '正在拉取历史记录…',
    beginningOfHistory: '已到达此房间的历史起点',
    emptyTimelineTitle: '这里还没有消息',
    emptyTimelineDesc: '发送第一条消息，或者直接粘贴截图、拖入文件开始讨论。',
    scrollToLatest: '回到底部',
    replyAction: '回复',
    replyingTo: '正在回复',
    originalMessageUnavailable: '原消息尚未加载或不可用',
    showMore: '展开全文',
    showLess: '收起内容',
    linkPreviewLabel: '外部链接',
    statusSending: '发送中…',
    statusUploading: '上传中 {progress}%',
    statusFailed: '发送失败',
    readBySingle: '{name} 已读',
    readByMultiple: '{name} 等 {count} 人已读',
    typingSingle: '{name} 正在输入…',
    typingTwo: '{name1} 和 {name2} 正在输入…',
    typingMany: '{name1}、{name2} 等 {count} 人正在输入…',
    messageRedacted: '此消息已被撤回',
    encryptedFallbackTitle: '无法解密此加密消息',
    encryptedFallbackDesc: '当前浏览器会话未持有此房间的 Megolm 会话密钥（未导入密钥备份或未完成交叉验证）。请在已验证客户端查看，或于未加密房间沟通。',
    encryptedAlgorithmLabel: '算法',
    encryptedDeviceLabel: '发送设备',
  },
  composer: {
    placeholder: '输入消息，Enter 发送，Shift + Enter 换行，支持粘贴截图或拖拽文件…',
    placeholderEncrypted: '发送消息至加密房间（本 Web 会话将以标准事件提交，若服务端强制加密可能受限）…',
    send: '发送',
    attachFiles: '添加附件',
    pasteHint: '支持 Ctrl/Cmd + V 粘贴图片、视频与文件',
    dropTitle: '松开即可添加附件',
    dropSubtitle: '支持图片、视频、音频及常见文档，将在发送前展示预览',
    dropLimitHint: '单文件最大 50 MB · 单次最多 6 个附件',
    fileTooLarge: '「{name}」超出 50 MB 大小限制，已跳过。',
    fileTypeUnsupported: '「{name}」文件类型暂不支持或无法读取。',
    tooManyAttachments: '单次最多附带 6 个文件，多余项目已忽略。',
    attachmentCount: '待发送附件（{count}）',
    captionPlaceholder: '添加文字说明（可选）…',
  },
  media: {
    loadingMedia: '正在加载媒体…',
    mediaError: '媒体加载失败',
    lightboxZoomIn: '放大',
    lightboxZoomOut: '缩小',
    lightboxReset: '重置缩放',
    videoUnsupported: '当前浏览器不支持内嵌播放此视频格式。',
    downloadFile: '下载文件',
  },
  inspector: {
    title: '房间与安全信息',
    aboutSection: '基本信息',
    roomIdLabel: '房间 ID',
    aliasLabel: '主别名',
    topicLabel: '房间主题',
    noTopic: '暂未设置主题',
    encryptionSection: '加密与设备密钥状态',
    encryptionEnabled: '已启用端到端加密',
    encryptionDisabled: '未启用端到端加密',
    algorithmLabel: '加密算法',
    deviceIdLabel: '当前设备 ID',
    keyStatusLabel: '密钥状态',
    keyStatusWebFallback: '未验证浏览器会话（无本地 Megolm 密钥库）',
    keyStatusNotice: '该房间启用了 Matrix E2EE。由于当前轻量 Web 客户端未加载原生 Olm/Megolm 密钥备份，历史与实时密文消息将以安全降级卡片显示，避免静默丢失。',
    membersSection: '房间成员',
    leaveRoom: '退出房间',
    leaveConfirm: '确定要退出当前房间吗？',
  },
  roomModal: {
    title: '加入或创建房间',
    tabJoin: '加入现有房间',
    tabCreate: '创建新房间',
    joinInputLabel: '房间别名或房间 ID',
    joinInputPlaceholder: '#general:example.org 或 !roomid:example.org',
    joinButton: '加入房间',
    joining: '正在加入…',
    createNameLabel: '房间名称',
    createNamePlaceholder: '例如：产品研发同步',
    createTopicLabel: '房间主题（可选）',
    createTopicPlaceholder: '简述讨论主题与公告…',
    createPrivateLabel: '设为私有房间（仅受邀成员可加入）',
    createButton: '创建房间',
    creating: '正在创建…',
  },
  time: {
    today: '今天',
    yesterday: '昨天',
  },
};
