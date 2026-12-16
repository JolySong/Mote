export interface TranslationDictionary {
  common: {
    appName: string;
    pageTitle: string;
    pageDescription: string;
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
    accentLabel: string;
    accentTeal: string;
    accentCobalt: string;
    accentAmber: string;
    accentCustom: string;
    fontSizeLabel: string;
    fontSizeSmall: string;
    fontSizeDefault: string;
    fontSizeLarge: string;
    fontSizeXLarge: string;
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
    noAccountPrompt: string;
    openRegisterButton: string;
    loginButton: string;
    registerButton: string;
    landingHeadline: string;
    landingSubtitle: string;
    modalLoginTitle: string;
    modalLoginSubtitle: string;
    switchToRegister: string;
    switchToRegisterAction: string;
    switchToLogin: string;
    switchToLoginAction: string;
    featureAssistantTitle: string;
    featureAssistantDesc: string;
  };
  register: {
    title: string;
    subtitle: string;
    homeserverLabel: string;
    usernameLabel: string;
    usernamePlaceholder: string;
    displayNameLabel: string;
    displayNamePlaceholder: string;
    matrixIdPreview: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    confirmPasswordLabel: string;
    confirmPasswordPlaceholder: string;
    tokenLabel: string;
    tokenOptionalSuffix: string;
    tokenRequiredSuffix: string;
    tokenPlaceholder: string;
    tokenHint: string;
    probeStatusOpen: string;
    probeStatusTokenRequired: string;
    probeStatusDisabled: string;
    submitButton: string;
    submitting: string;
    errorEmptyUsername: string;
    errorInvalidUsername: string;
    errorPasswordTooShort: string;
    errorPasswordMismatch: string;
    errorTokenRequired: string;
    errorUnsupportedFlow: string;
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
    mediaStickerPreview: string;
    mediaVideoPreview: string;
    mediaAudioPreview: string;
    mediaFilePreview: string;
    noMessagesYet: string;
    draftPrefix: string;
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
    quoteReplyAction: string;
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
    redactedByOtherToast: string;
    redactedByMemberToast: string;
    redactedInRoomOtherToast: string;
    redactedInRoomMemberToast: string;
    redactedBySelfToast: string;
    encryptedFallbackTitle: string;
    encryptedFallbackDesc: string;
    encryptedAlgorithmLabel: string;
    encryptedDeviceLabel: string;
    editedTag: string;
    editAction: string;
    redactAction: string;
    redactConfirm: string;
    reactAction: string;
    saveAsStickerAction: string;
    savedAsStickerToast: string;
    saveAsStickerFailedToast: string;
    searchButton: string;
    searchPlaceholder: string;
    searchNoResults: string;
    searchMatchCount: string;
    searchPrev: string;
    searchNext: string;
    incomingSasBanner: string;
    openSecurityPanel: string;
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
    mentionTrigger: string;
    mentionRoomLabel: string;
    mentionRoomDesc: string;
    mentionEmpty: string;
    mentionHint: string;
    editingBanner: string;
    saveEdit: string;
    compressImagesOn: string;
    compressImagesOff: string;
    compressImagesHint: string;
    emojiTrigger: string;
    emojiSearchPlaceholder: string;
    emojiEmpty: string;
    emojiRecent: string;
    emojiPeople: string;
    emojiNature: string;
    emojiFoods: string;
    emojiActivity: string;
    emojiPlaces: string;
    emojiObjects: string;
    emojiSymbols: string;
    emojiFlags: string;
    emoteAutocompleteTrigger: string;
    emoteAutocompleteEmpty: string;
    emoteAutocompleteHint: string;
  };
  stickers: {
    tabEmoji: string;
    tabCustom: string;
    tabOnline: string;
    customSearchPlaceholder: string;
    customEmptyTitle: string;
    customEmptyDesc: string;
    customUploadFirst: string;
    manageButton: string;
    modeSticker: string;
    modeInline: string;
    insertInlineTooltip: string;
    sendStickerTooltip: string;
    onlineSearchPlaceholder: string;
    onlineLoading: string;
    onlineEmpty: string;
    onlineError: string;
    onlineSourceChinese: string;
    onlineSourceKlipy: string;
    onlineSourceGiphy: string;
    onlineCollectAction: string;
    onlineCollected: string;
    onlineCollectSuccess: string;
    onlineCollectFailed: string;
    onlineSendFailed: string;
    managerTitle: string;
    managerSubtitle: string;
    managerUploadButton: string;
    managerUploading: string;
    managerUploadHint: string;
    managerSearchPlaceholder: string;
    managerEmpty: string;
    managerShortcodeLabel: string;
    managerDescLabel: string;
    managerUsageLabel: string;
    managerUsageBoth: string;
    managerUsageSticker: string;
    managerUsageInline: string;
    managerSave: string;
    managerDelete: string;
    managerDeleteConfirm: string;
    managerUploadSuccess: string;
    managerUpdateSuccess: string;
    managerDeleteSuccess: string;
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
    enableEncryption: string;
    enableEncryptionConfirm: string;
    enablingEncryption: string;
    encryptionEnabledSuccess: string;
    encryptionIrreversibleHint: string;
    algorithmLabel: string;
    deviceIdLabel: string;
    keyFingerprintLabel: string;
    keyStatusLabel: string;
    keyStatusReady: string;
    keyStatusInitializing: string;
    keyStatusError: string;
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
    createEncryptLabel: string;
    createEncryptHint: string;
    createButton: string;
    creating: string;
  };
  profile: {
    title: string;
    subtitle: string;
    openSettings: string;
    basicInfoSection: string;
    basicInfoHint: string;
    preferencesSection: string;
    preferencesHint: string;
    avatarLabel: string;
    uploadAvatar: string;
    removeAvatar: string;
    avatarHint: string;
    displayNameLabel: string;
    displayNamePlaceholder: string;
    usernameLockedHint: string;
    nicknameHint: string;
    matrixIdLabel: string;
    homeserverLabel: string;
    deviceIdLabel: string;
    saveButton: string;
    saving: string;
    uploadingAvatar: string;
    savedSuccess: string;
    errorAvatarTooLarge: string;
    errorAvatarType: string;
    tabGeneral: string;
    tabSecurity: string;
  };
  assistant: {
    name: string;
    topic: string;
    sidebarSubtitle: string;
    headerSubtitle: string;
    emptyTitle: string;
    emptyDesc: string;
    composerPlaceholder: string;
    opening: string;
    openFailed: string;
  };
  roomSettings: {
    editButton: string;
    cancelEdit: string;
    sectionTitle: string;
    avatarLabel: string;
    uploadAvatar: string;
    removeAvatar: string;
    nameLabel: string;
    namePlaceholder: string;
    topicLabel: string;
    topicPlaceholder: string;
    joinRuleLabel: string;
    joinRuleInvite: string;
    joinRulePublic: string;
    saveButton: string;
    saving: string;
    savedSuccess: string;
    permissionHint: string;
  };
  invite: {
    buttonLabel: string;
    title: string;
    subtitle: string;
    userIdLabel: string;
    userIdPlaceholder: string;
    reasonLabel: string;
    reasonPlaceholder: string;
    searchPlaceholder: string;
    searchLoading: string;
    searchEmpty: string;
    alreadyJoined: string;
    alreadyInvited: string;
    invitedMembersHeader: string;
    sendInvite: string;
    sending: string;
    invitedSuccess: string;
    errorInvalidUserId: string;
  };
  notifications: {
    label: string;
    description: string;
    enabledStatus: string;
    deniedStatus: string;
    unsupportedStatus: string;
    macOsHint: string;
    windowsOsHint: string;
    genericOsHint: string;
    testButton: string;
    testTitle: string;
    testBody: string;
    testSentToast: string;
    testFailedToast: string;
    enabledToast: string;
    disabledToast: string;
    deniedToast: string;
    encryptedBody: string;
    inviteTitle: string;
    inviteBody: string;
  };
  time: {
    today: string;
    yesterday: string;
  };
  pwa: {
    installTitle: string;
    installButton: string;
    installIosButton: string;
    iosGuideTitle: string;
    iosGuideStep1: string;
    iosGuideStep2: string;
    offlineBanner: string;
    installedStatus: string;
    sectionTitle: string;
    sectionDesc: string;
    browserHint: string;
  };
  security: {
    keyBackupTitle: string;
    keyBackupDesc: string;
    backupStatusActive: string;
    backupStatusServerOnly: string;
    backupStatusNone: string;
    createBackupButton: string;
    creatingBackup: string;
    recoveryKeyNotice: string;
    restoreInputLabel: string;
    restoreInputPlaceholder: string;
    restoreButton: string;
    restoring: string;
    restoreSuccess: string;
    backupCreatedSuccess: string;
    localKeysTitle: string;
    exportKeysButton: string;
    importKeysButton: string;
    exportKeysSuccess: string;
    importKeysSuccess: string;
    devicesTitle: string;
    devicesDesc: string;
    refreshDevices: string;
    currentDeviceBadge: string;
    verifiedBadge: string;
    unverifiedBadge: string;
    fingerprintLabel: string;
    lastSeenLabel: string;
    renameDevice: string;
    saveDeviceName: string;
    verifySasButton: string;
    trustLocalButton: string;
    untrustLocalButton: string;
    signOutDeviceButton: string;
    deletePasswordPrompt: string;
    deletePasswordPlaceholder: string;
    confirmDeleteDevice: string;
    deviceRenamedSuccess: string;
    deviceDeletedSuccess: string;
    deviceTrustUpdated: string;
    sasTitle: string;
    sasIncoming: string;
    sasOutgoing: string;
    sasWaitingAccept: string;
    sasReadyHint: string;
    sasStartButton: string;
    sasAcceptButton: string;
    sasCompareHint: string;
    sasMatchButton: string;
    sasWaitingOther: string;
    sasDone: string;
    sasCancelled: string;
    sasCancelButton: string;
  };
  privacy: {
    shieldTitle: string;
    shieldHint: string;
    shieldResumeButton: string;
  };
  update: {
    title: string;
    description: string;
    updateNowButton: string;
    updating: string;
    laterButton: string;
  };
}

export const zhCN: TranslationDictionary = {
  common: {
    appName: '微尘 · Continuwuity',
    pageTitle: '微尘 · Continuwuity 即时通讯',
    pageDescription: '基于 Continuwuity（Matrix 协议）的现代卡片式即时通讯客户端，支持实时同步、个人助手记录与多端媒体传输。',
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
    accentLabel: '主题色',
    accentTeal: '青碧',
    accentCobalt: '霁蓝',
    accentAmber: '琥珀',
    accentCustom: '自定义',
    fontSizeLabel: '字体大小',
    fontSizeSmall: '小',
    fontSizeDefault: '标准',
    fontSizeLarge: '大',
    fontSizeXLarge: '特大',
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
    featureE2eeTitle: 'Matrix 官方端到端加密',
    featureE2eeDesc: '集成 Matrix 官方 Rust Crypto WASM 引擎，支持 Olm/Megolm 端到端加密消息与加密媒体传输。',
    errorEmptyServer: '请先输入有效的 Homeserver 域名或地址。',
    errorEmptyCredentials: '请输入用户名和密码。',
    errorEmptyToken: '请输入有效的 Access Token。',
    errorCorsOrNetwork: '无法连接到该节点，请检查地址是否正确以及服务端是否已开启 CORS。',
    noAccountPrompt: '还没有该节点的账号？',
    openRegisterButton: '注册新账号',
    loginButton: '登录',
    registerButton: '注册',
    landingHeadline: '轻盈如微尘，连接每一刻。',
    landingSubtitle: '基于开放 Matrix 协议的纯净即时通讯空间。极速同步、截图直发与个人记录，让沟通回归专注与克制。',
    modalLoginTitle: '登录账号',
    modalLoginSubtitle: '输入你的用户名与密码继续',
    switchToRegister: '还没有账号？',
    switchToRegisterAction: '立即注册',
    switchToLogin: '已有账号？',
    switchToLoginAction: '前往登录',
    featureAssistantTitle: '个人助手空间',
    featureAssistantDesc: '仅自己可见的私密记录流，跨端同步备忘、代码片段、截图与文件。',
  },
  register: {
    title: '创建新账号',
    subtitle: '填写用户名与密码，注册后自动登录',
    homeserverLabel: 'Homeserver 地址或域名',
    usernameLabel: '用户名',
    usernamePlaceholder: '英文字母（支持大小写）、数字及 . _ -',
    displayNameLabel: '昵称（可选）',
    displayNamePlaceholder: '对外展示的昵称，支持大小写与中文',
    matrixIdPreview: '将创建的 Matrix ID',
    passwordLabel: '密码',
    passwordPlaceholder: '至少 6 位字符',
    confirmPasswordLabel: '确认密码',
    confirmPasswordPlaceholder: '再次输入密码',
    tokenLabel: '注册令牌 / 邀请码',
    tokenOptionalSuffix: '（可选）',
    tokenRequiredSuffix: '（服务端要求）',
    tokenPlaceholder: '如节点开启了邀请码注册，请填写令牌',
    tokenHint: 'Continuwuity 若配置了注册令牌（registration_token），需在此填写后方可注册。',
    probeStatusOpen: '该节点支持开放注册',
    probeStatusTokenRequired: '该节点要求提供注册令牌（Registration Token）',
    probeStatusDisabled: '该节点可能未开放自助注册',
    submitButton: '注册并登录',
    submitting: '正在创建账号…',
    errorEmptyUsername: '请输入用户名。',
    errorInvalidUsername: '用户名仅支持英文字母（大小写均可）、数字及 . _ = - / 字符。',
    errorPasswordTooShort: '密码长度至少为 6 位。',
    errorPasswordMismatch: '两次输入的密码不一致。',
    errorTokenRequired: '该 Homeserver 要求填写有效的注册令牌才能完成注册。',
    errorUnsupportedFlow: '该节点需要当前弹窗暂不支持的交互式验证步骤（{stages}）。',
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
    encryptedPreview: '加密消息（等待会话密钥）',
    mediaImagePreview: '[图片]',
    mediaStickerPreview: '[贴纸]',
    mediaVideoPreview: '[视频]',
    mediaAudioPreview: '[音频]',
    mediaFilePreview: '[文件]',
    noMessagesYet: '暂无消息',
    draftPrefix: '[草稿]',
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
    quoteReplyAction: '引用回复',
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
    redactedByOtherToast: '对方已撤回一条消息',
    redactedByMemberToast: '{name} 已撤回一条消息',
    redactedInRoomOtherToast: '{room} · 对方已撤回一条消息',
    redactedInRoomMemberToast: '{room} · {name} 已撤回一条消息',
    redactedBySelfToast: '已撤回该消息',
    encryptedFallbackTitle: '暂无法解密此加密消息',
    encryptedFallbackDesc: '本设备尚未收到该条消息的 Megolm 历史密钥（例如在当前浏览器登录前发送）。若发件端或你已登录的其他设备补发密钥，消息将自动解密显示。',
    encryptedAlgorithmLabel: '算法',
    encryptedDeviceLabel: '发送设备',
    editedTag: '已编辑',
    editAction: '编辑消息',
    redactAction: '撤回消息',
    redactConfirm: '撤回后房间内所有成员都将不再看到原消息内容，确定撤回吗？',
    reactAction: '表情回应',
    saveAsStickerAction: '添加到表情包',
    savedAsStickerToast: '已添加到我的自定义表情包',
    saveAsStickerFailedToast: '添加到表情包失败',
    searchButton: '搜索聊天记录',
    searchPlaceholder: '搜索当前房间消息…',
    searchNoResults: '无匹配',
    searchMatchCount: '{current} / {total}',
    searchPrev: '上一条匹配',
    searchNext: '下一条匹配',
    incomingSasBanner: '收到来自设备 {device} 的跨设备安全验证请求',
    openSecurityPanel: '去处理',
  },
  composer: {
    placeholder: '输入消息，Enter 发送，Shift + Enter 换行，支持粘贴截图或拖拽文件…',
    placeholderEncrypted: '发送端到端加密消息（Olm/Megolm 加密，Enter 发送，支持加密图片与文件）…',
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
    mentionTrigger: '提及房间成员 (@)',
    mentionRoomLabel: '所有人',
    mentionRoomDesc: '通知当前房间所有成员',
    mentionEmpty: '未找到匹配的房间成员',
    mentionHint: '↑↓ 选择 · Enter 确认 · Esc 关闭',
    editingBanner: '正在编辑消息',
    saveEdit: '保存修改',
    compressImagesOn: '智能压缩',
    compressImagesOff: '原图发送',
    compressImagesHint: '切换图片智能压缩发送或保留原图发送',
    emojiTrigger: '选择表情',
    emojiSearchPlaceholder: '搜索 Emoji…',
    emojiEmpty: '未找到匹配的表情',
    emojiRecent: '最近使用',
    emojiPeople: '表情与人物',
    emojiNature: '动物与自然',
    emojiFoods: '食物与饮品',
    emojiActivity: '运动与活动',
    emojiPlaces: '旅行与地点',
    emojiObjects: '日常物品',
    emojiSymbols: '常用符号',
    emojiFlags: '旗帜',
    emoteAutocompleteTrigger: '自定义行内表情 (:)',
    emoteAutocompleteEmpty: '未找到匹配的自定义表情',
    emoteAutocompleteHint: '↑↓ 选择 · Enter 插入 · Esc 关闭',
  },
  stickers: {
    tabEmoji: 'Emoji',
    tabCustom: '自定义',
    tabOnline: '在线搜索',
    customSearchPlaceholder: '搜索我的表情包或 :短码…',
    customEmptyTitle: '还没有自定义表情包',
    customEmptyDesc: '上传 PNG、GIF、WebP 图片，或右键/长按聊天图片一键收藏，自动同步到 Matrix 账号。',
    customUploadFirst: '上传表情包',
    manageButton: '管理',
    modeSticker: '发贴纸',
    modeInline: '插行内',
    insertInlineTooltip: '以行内表情插入输入框',
    sendStickerTooltip: '点击直接发送大贴纸',
    onlineSearchPlaceholder: '搜中文表情包、GIF（如 开心、摸鱼、猫猫）…',
    onlineLoading: '正在搜索表情包…',
    onlineEmpty: '没有找到相关表情包，换个关键词试试',
    onlineError: '在线搜索暂时不可用，请稍后重试',
    onlineSourceChinese: '中文表情',
    onlineSourceKlipy: 'KLIPY',
    onlineSourceGiphy: 'GIPHY',
    onlineCollectAction: '收藏到我的表情包',
    onlineCollected: '已收藏',
    onlineCollectSuccess: '已收藏到我的表情包并多端同步',
    onlineCollectFailed: '收藏表情包失败',
    onlineSendFailed: '发送在线贴纸失败',
    managerTitle: '管理自定义表情包',
    managerSubtitle: '上传与整理的表情包通过 Matrix 账号数据（im.ponies.user_emotes）多端自动同步。',
    managerUploadButton: '批量上传图片',
    managerUploading: '上传中 {done}/{total}…',
    managerUploadHint: '支持 PNG / JPG / WebP / GIF（保留动图），单张最大 5 MB',
    managerSearchPlaceholder: '筛选短码或关键词…',
    managerEmpty: '暂无表情包，点击上方按钮批量上传',
    managerShortcodeLabel: '短码',
    managerDescLabel: '关键词 / 描述',
    managerUsageLabel: '用途',
    managerUsageBoth: '贴纸 + 行内',
    managerUsageSticker: '仅大贴纸',
    managerUsageInline: '仅行内',
    managerSave: '保存',
    managerDelete: '删除',
    managerDeleteConfirm: '确认删除？',
    managerUploadSuccess: '已添加 {count} 个表情包',
    managerUpdateSuccess: '表情包信息已更新',
    managerDeleteSuccess: '已删除表情包',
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
    enableEncryption: '启用端到端加密',
    enableEncryptionConfirm: '启用后将不可关闭，确定为此房间开启端到端加密吗？',
    enablingEncryption: '正在启用…',
    encryptionEnabledSuccess: '已为当前房间启用端到端加密',
    encryptionIrreversibleHint: '按 Matrix 协议规范，端到端加密（m.megolm.v1.aes-sha2）开启后无法关闭。',
    algorithmLabel: '加密算法',
    deviceIdLabel: '当前设备 ID',
    keyFingerprintLabel: '设备密钥指纹 (Ed25519)',
    keyStatusLabel: '密钥状态',
    keyStatusReady: '已启用 Matrix 官方 Olm/Megolm 本地密钥库',
    keyStatusInitializing: '正在初始化加密密钥库…',
    keyStatusError: '加密引擎初始化失败',
    keyStatusNotice: '该房间已通过 Matrix 官方 Rust Crypto WASM 引擎启用端到端加密，消息与媒体附件均在浏览器本地加密后传输；登录前的历史密文仍需对应会话密钥方可解密。',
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
    createEncryptLabel: '启用端到端加密（m.megolm.v1.aes-sha2）',
    createEncryptHint: '开启后无法关闭；房间内的文本与媒体附件都将通过 Olm/Megolm 在本地加密后传输。',
    createButton: '创建房间',
    creating: '正在创建…',
  },
  profile: {
    title: '个人中心',
    subtitle: '管理你在当前 Continuwuity 节点的个人资料、界面外观、字体大小与通知偏好。',
    openSettings: '打开个人中心',
    basicInfoSection: '基础信息',
    basicInfoHint: '头像与昵称保存后将同步到你的 Matrix 账号，昵称支持大小写且可随时修改。',
    preferencesSection: '界面偏好',
    preferencesHint: '语言、外观、字体大小与通知设置会立即生效并保存在本地。',
    avatarLabel: '个人头像',
    uploadAvatar: '选择新头像',
    removeAvatar: '移除头像',
    avatarHint: '支持 PNG、JPG、WebP、GIF，大小不超过 10 MB',
    displayNameLabel: '昵称',
    displayNamePlaceholder: '输入对外展示的昵称（支持大小写、中文、数字）',
    usernameLockedHint: '不支持修改',
    nicknameHint: '支持大小写，可随时修改',
    matrixIdLabel: 'Matrix ID',
    homeserverLabel: '当前节点',
    deviceIdLabel: '设备 ID',
    saveButton: '保存资料',
    saving: '正在保存…',
    uploadingAvatar: '上传头像 {progress}%',
    savedSuccess: '个人资料已更新',
    errorAvatarTooLarge: '头像图片不能超过 10 MB。',
    errorAvatarType: '请选择有效的图片文件（PNG / JPG / WebP / GIF）。',
    tabGeneral: '基础与偏好',
    tabSecurity: '安全与设备',
  },
  assistant: {
    name: '个人助手',
    topic: '与自己对话的私密记录空间，用于保存灵感、待办、代码片段与多端文件传输。',
    sidebarSubtitle: '与自己对话 · 随手记录与文件传输',
    headerSubtitle: '仅自己可见 · 个人记录与备忘空间',
    emptyTitle: '随时记录你的想法与文件',
    emptyDesc: '这里只对你自己可见。可以发送文字备忘、链接、代码片段，或直接粘贴截图与拖入文件，自动同步到你的 Matrix 账号。',
    composerPlaceholder: '记一条备忘、待办、链接，或粘贴截图 / 拖入文件保存…',
    opening: '正在进入个人助手…',
    openFailed: '无法打开个人助手房间，请稍后重试。',
  },
  roomSettings: {
    editButton: '房间设置',
    cancelEdit: '取消编辑',
    sectionTitle: '编辑房间设置',
    avatarLabel: '房间头像',
    uploadAvatar: '更换头像',
    removeAvatar: '移除头像',
    nameLabel: '房间名称',
    namePlaceholder: '输入房间名称',
    topicLabel: '房间主题',
    topicPlaceholder: '输入房间介绍或公告…',
    joinRuleLabel: '加入权限',
    joinRuleInvite: '仅受邀加入（私有）',
    joinRulePublic: '公开房间（任何人可加入）',
    saveButton: '保存房间设置',
    saving: '正在保存…',
    savedSuccess: '房间设置已更新',
    permissionHint: '修改房间名称、头像、主题或权限需要对应的房间管理员权限等级。',
  },
  invite: {
    buttonLabel: '邀请成员',
    title: '邀请成员加入房间',
    subtitle: '输入完整 Matrix ID 或搜索本节点用户目录发送房间邀请。',
    userIdLabel: '目标用户 Matrix ID',
    userIdPlaceholder: '例如 @bob:matrix1.ccwu.cc',
    reasonLabel: '邀请附言（可选）',
    reasonPlaceholder: '例如：欢迎加入项目讨论组',
    searchPlaceholder: '搜索本节点用户名或昵称…',
    searchLoading: '正在搜索用户目录…',
    searchEmpty: '未搜索到匹配用户，可直接填写完整 Matrix ID 邀请。',
    alreadyJoined: '已在房间',
    alreadyInvited: '已邀请',
    invitedMembersHeader: '已发出邀请',
    sendInvite: '发送邀请',
    sending: '正在发送…',
    invitedSuccess: '已向 {userId} 发送房间邀请',
    errorInvalidUserId: '请输入有效的 Matrix ID（格式为 @用户名:域名）。',
  },
  notifications: {
    label: '新消息浏览器通知',
    description: '开启后在 Windows 与 macOS 桌面弹出新消息提醒',
    enabledStatus: '已开启 · 切换窗口或非当前会话收到消息时提醒',
    deniedStatus: '浏览器已拒绝通知权限',
    unsupportedStatus: '当前浏览器或非 HTTPS 环境暂不支持桌面通知',
    macOsHint: '请在浏览器站点设置及 macOS「系统设置 → 通知」中允许当前浏览器发送通知。',
    windowsOsHint: '请在浏览器站点设置及 Windows「设置 → 系统 → 通知」中允许通知。',
    genericOsHint: '请在浏览器地址栏的站点权限设置中重新允许通知。',
    testButton: '发送测试通知',
    testTitle: '微尘 · 通知已就绪',
    testBody: '你将在收到新的聊天消息时看到类似的系统桌面提醒。',
    testSentToast: '已发送测试通知，请留意系统通知中心',
    testFailedToast: '无法弹出系统通知，请检查浏览器或系统免打扰设置',
    enabledToast: '已开启新消息浏览器通知',
    disabledToast: '已关闭新消息浏览器通知',
    deniedToast: '未获得通知权限，请在浏览器设置中允许后重试',
    encryptedBody: '收到一条加密消息',
    inviteTitle: '新的房间邀请',
    inviteBody: '{sender} 邀请你加入「{room}」',
  },
  time: {
    today: '今天',
    yesterday: '昨天',
  },
  pwa: {
    installTitle: '安装桌面应用',
    installButton: '安装到桌面',
    installIosButton: '添加到主屏幕',
    iosGuideTitle: '在 Safari 中添加到主屏幕',
    iosGuideStep1: '点击浏览器底部或顶部的「分享」按钮。',
    iosGuideStep2: '向下滚动并选择「添加到主屏幕」，即可作为独立应用启动。',
    offlineBanner: '当前处于离线模式，正在浏览本地缓存记录',
    installedStatus: '已安装为独立桌面应用',
    sectionTitle: '桌面应用 (PWA)',
    sectionDesc: '安装到桌面或程序坞，获得独立窗口、更快的启动速度与离线浏览体验。',
    browserHint: '若未出现安装按钮，也可通过浏览器地址栏右侧的安装图标手动安装。',
  },
  security: {
    keyBackupTitle: '端到端密钥备份与恢复',
    keyBackupDesc: '将本地 Megolm 房间密钥加密备份到服务器，或在更换浏览器时使用恢复密钥一键解密历史消息。',
    backupStatusActive: '已开启自动备份 · 版本 v{version}（已备份 {count} 条会话）',
    backupStatusServerOnly: '服务器已有备份 v{version}（{count} 条会话），当前设备尚未恢复',
    backupStatusNone: '尚未在服务器创建密钥备份',
    createBackupButton: '创建密钥备份并生成恢复密钥',
    creatingBackup: '正在创建备份…',
    recoveryKeyNotice: '请立即复制并妥善保存下方恢复密钥（仅显示一次），未来在新设备登录时用于恢复历史加密消息：',
    restoreInputLabel: '使用恢复密钥恢复历史消息',
    restoreInputPlaceholder: '粘贴你的 Base64 恢复密钥…',
    restoreButton: '立即恢复',
    restoring: '正在恢复…',
    restoreSuccess: '已恢复 {imported} / {total} 条会话密钥，正在自动重新解密消息',
    backupCreatedSuccess: '密钥备份已创建（版本 v{version}），请立即保存恢复密钥',
    localKeysTitle: '本地密钥文件导出 / 导入',
    exportKeysButton: '导出密钥 (.json)',
    importKeysButton: '导入密钥 (.json)',
    exportKeysSuccess: '已导出本地房间密钥文件',
    importKeysSuccess: '已导入 {imported} / {total} 条本地密钥',
    devicesTitle: '已登录设备管理与验证',
    devicesDesc: '查看当前账号的所有设备会话，支持重命名、踢出陌生设备，或通过 Emoji 验证码完成跨设备互信。',
    refreshDevices: '刷新列表',
    currentDeviceBadge: '当前设备',
    verifiedBadge: '已验证',
    unverifiedBadge: '未验证',
    fingerprintLabel: '指纹',
    lastSeenLabel: '最近活跃',
    renameDevice: '重命名',
    saveDeviceName: '保存',
    verifySasButton: 'Emoji 验证',
    trustLocalButton: '标记信任',
    untrustLocalButton: '取消信任',
    signOutDeviceButton: '踢出设备',
    deletePasswordPrompt: '服务端要求验证账号密码以移除设备 {deviceId}：',
    deletePasswordPlaceholder: '输入当前账号密码',
    confirmDeleteDevice: '确认移除',
    deviceRenamedSuccess: '设备名称已更新',
    deviceDeletedSuccess: '已移除该设备会话',
    deviceTrustUpdated: '设备信任状态已更新',
    sasTitle: '跨设备安全验证 (SAS)',
    sasIncoming: '来自设备 {deviceId} 的验证请求',
    sasOutgoing: '正在与设备 {deviceId} 验证',
    sasWaitingAccept: '等待对方设备接受验证请求…',
    sasReadyHint: '对方已接受请求，点击下方按钮生成 Emoji 验证码。',
    sasStartButton: '开始比对 Emoji',
    sasAcceptButton: '接受请求',
    sasCompareHint: '请确认两台设备上显示的 7 个 Emoji 图案与顺序完全一致：',
    sasMatchButton: '完全一致，确认验证',
    sasWaitingOther: '你已确认一致，正在等待对方设备确认…',
    sasDone: '验证已完成，该设备已标记为受信任！',
    sasCancelled: '验证已取消',
    sasCancelButton: '取消验证',
  },
  privacy: {
    shieldTitle: '防窥保护已开启',
    shieldHint: '窗口已失去焦点，聊天内容已自动模糊隐藏。切回窗口或点击任意处即可恢复查看。',
    shieldResumeButton: '恢复查看',
  },
  update: {
    title: '发现新版本',
    description: '已检测到最新部署版本，点击立即更新即可生效，无需重新登录。',
    updateNowButton: '立即更新',
    updating: '正在更新…',
    laterButton: '稍后',
  },
};
