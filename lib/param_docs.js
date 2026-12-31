'use strict';
// 每个接口的参数说明（可选参数、必填、类型、枚举、默认值）与功能描述。
// 测试台参数面板与 docs/API.md「参数说明」表均由此生成（data/param_docs.json）。
// 字段：{ desc, note?, params: { 参数名: { d: 描述, req?: true, en?: 枚举, t?: 类型覆盖 } } }
// 默认值/类型由 lib/templates.js 的 param 自动推导，这里只需写「说明」。

const D = {
  // ═════════════ car-cgi：车机专属模块（music.qqmusicCar.* / music.longRadioCar.*）═════════════
  'music.qqmusicCar.HomePageSvr/GetNavTabConf': {
    desc: '首页顶部导航 Tab 配置（我的 / 推荐 / 全景声 / 高品质 / 听书），决定 Tab 顺序与显示',
    params: {},
  },
  'music.qqmusicCar.HomePageSvr/GetRecmPageConfV3': {
    desc: '推荐页各卡片模块配置（For You、每日30首、听歌报告、百万收藏、also-like 等）',
    params: {},
  },
  'music.qqmusicCar.AdvertConfSvr/GetAdvertConf': {
    desc: '首页 / 播放页广告位配置（开关、素材、跳转）',
    params: {},
  },
  'music.qqmusicCar.MinePageSvr/GetMineConfV3': {
    desc: '「我的」页配置（功能入口、套餐位、文案）',
    params: {},
  },
  'music.qqmusicCar.UniteConfSvr/GetUniteConfV3': {
    desc: '统一配置（首页全局开关、设置页开关项）',
    params: {},
  },
  'music.qqmusicCar.UniteConfSvr/GetTextConf': {
    desc: '文案配置（各页面标题 / 提示文案）',
    params: {},
  },
  'music.qqmusicCar.UniteConfSvr/GetOrnamentConf': {
    desc: '伪装扮中心配置（播放器皮肤 / 挂件资源包）',
    params: {
      type: { d: '装扮类型（0 默认；1/2/3 实测均返回「未找到对应配置」）', en: '0 默认' },
    },
  },
  'music.qqmusicCar.HifiPageSvr/Get51AlbumInfo': {
    desc: '全景声「5.1 环绕声」专辑列表（分页）',
    params: {
      offset: { d: '起始偏移，0 为第一页' },
      num: { d: '每页数量（抓包 20，实测 5 也可）' },
    },
  },
  'music.qqmusicCar.SingerInfoSvr/GetSingerInfo': {
    desc: '歌手信息（播放页「更多 → 歌手」/ 歌手页，返回歌手资料、专辑数、关注数）',
    params: {
      singer_mid: { d: '歌手 mid（如 004Nd1Ks0sVf8b），必填', req: true },
    },
  },
  'music.longRadioCar.LongRadioCarContent/GetChannelPage': {
    desc: '听书频道页内容（按大类 + 频道取货架与节目列表）',
    params: {
      categoryId: { d: '大类 ID（抓包 7 = 有声/听书）', en: '7 有声/听书' },
      channelId: { d: '频道 ID（抓包 11；不同 channel 对应不同内容货架）', en: '11 默认频道' },
      page: { d: '页码，从 1 开始' },
    },
  },
  'music.longRadioCar.LongRadioCarCategoryRelationServer/getFstClsInfo': {
    desc: '听书一级分类（响应 v_fst[] 内含 v_snd[] 二级分类，可用于 getSndClsInfo 的 fst_id/snd_id）',
    params: {},
  },
  'music.longRadioCar.LongRadioCarCategoryRelationServer/getSndClsInfo': {
    desc: '听书二级分类下的节目列表 + 排序 / 筛选',
    params: {
      fst_id: { d: '一级分类 ID（取自 getFstClsInfo 的 v_fst[].id，如 1198）' },
      snd_id: { d: '二级分类 ID（取自 v_fst[].v_snd[].classId，如 1203）' },
      sort_type: { d: '排序方式（抓包 5；不同值对应不同排序）', en: '5 默认排序' },
      begin: { d: '起始偏移，0 为第一页' },
      number: { d: '每页数量（抓包 20）' },
      filters: { d: '筛选条件数组（来自响应中的筛选项，如 [{id:-1,title:"全部",type:0}]）' },
    },
  },
  'music.longRadioCar.LongRadioCarModule/GetModuleContentPage': {
    desc: '听书模块内容页（首页模块 / 更多模块的节目列表，支持翻页）',
    params: {
      moduleId: { d: '模块 ID（抓包 142）', en: '142 默认模块' },
      page: { d: '页码，从 1 开始' },
    },
  },
  'music.longRadioCar.LongRadioCarToplist/LongRadioCarGetTop': {
    desc: '听书榜单（热播榜 / 飙升榜 / 新品榜 / 会员榜）',
    params: {
      topId: { d: '榜单 ID', en: '4013 热播榜 / 4015 飙升榜 / 4017 新品榜 / 4019 会员榜' },
      subId: { d: '一级分类 ID（1198 等，决定榜单内容范围）' },
    },
  },
  'UniteConfig.UniteConfigRead/GetUniteConfig': {
    desc: '统一配置原始接口（按时间戳 + 客户端类型拉取云端配置）',
    params: {
      timestamp: { d: '毫秒时间戳（模板 __NOW__ 由平台自动替换为当前时间）' },
      ct: { d: '客户端类型（26 = 车机）', en: '26 车机' },
      cv: { d: '客户端版本号（3190002 = 3.19.0.2）' },
    },
  },

  // ═════════════ u6-musics：会员 H5 / 订单 / 短链（h5Cgi，需 tmp_token）═════════════
  'music.vipsalecgi.CarCashierCgi/GetCarVipCashier': {
    desc: '车机会员收银台（会员套餐、价格、权益、支付渠道）',
    params: {
      thirdPartyChannelID: { d: '第三方渠道 ID（10049404 = 车机渠道）' },
      priceOfferGroupIDs: { d: '商品 / 报价组 ID 数组（取抓包样例 [1000127]）' },
      reportSource: { d: '来源标识（固定 jqy_car_apk）' },
      channelFilter: { d: '渠道过滤（1 = 车机）' },
    },
  },
  'music.salecgi.ScanOrderCgi/PlaceScanOrder': {
    desc: '创建扫码支付订单（返回 scanOrderID，供 GetScanOrder / GetScanOrderState 查询）',
    note: '会生成待支付订单记录（不扣款）；每次调用新建一单。',
    params: {
      offerID: { d: '商品 ID（抓包 car_hhlz_1328362）' },
      activityIDs: { d: '活动 ID 数组（无则空数组）' },
      businessType: { d: '业务类型（2 = 会员）' },
      extra: { d: '扩展对象：carChannelID / timestamp / sign / after_payment / platform（抓包原样值）' },
    },
  },
  'music.salecgi.ScanOrderCgi/GetScanOrderState': {
    desc: '查询扫码订单状态（是否已扫码 / 已支付）',
    params: {
      scanOrderID: { d: '订单 ID（模板 __AUTO__：平台自动调用 PlaceScanOrder 生成可用订单）', req: true },
    },
  },
  'music.salecgi.ScanOrderCgi/GetScanOrder': {
    desc: '查询扫码订单详情（订单号、金额、状态、二维码链接）',
    params: {
      scanOrderID: { d: '订单 ID（模板 __AUTO__ 由平台自动创建）', req: true },
    },
  },
  'music.shortUrl.sUrl/LongToShort': {
    desc: '长链转短链 / 生成二维码（会员中心 H5 链接分享用）',
    params: {
      longUrl: { d: '要转换的长链接', req: true },
      token: { d: '固定值 backdoor（抓包原值）' },
      expire: { d: '有效期（毫秒），默认 7 天 604800000 / 抓包 864000' },
      needQRCode: { d: '是否同时生成二维码：1 是 / 0 否' },
      qrParam: { d: '二维码参数对象 {size, margin, format}' },
    },
  },
  'userInfo.BaseUserInfoServer/get_user_baseinfo_v2': {
    desc: '用户基础信息（昵称、头像、VIP 状态等，按加密 UIN 查询）',
    params: {
      euin: { d: '加密 UIN（抓包脱敏值；需登录态）', req: true },
    },
  },

  // ═════════════ opi-get：开放平台 GET（x-qyopi-sign 自动签名）═════════════
  'opi:fcg_music_custom_search.fcg': {
    desc: '综合搜索：按关键词 + 类型返回歌曲 / 歌单 / 专辑 / MV / 歌手结果',
    note: 't 仅 0 单曲 / 3 歌单 / 8 专辑 / 12 MV 实测可用；其它值（1/2/4/5/6/7/9/10/11）返回 ret=100434。',
    params: {
      w: { d: '搜索关键词，必填', req: true },
      t: { d: '搜索类型', en: '0 单曲 / 3 歌单 / 8 专辑 / 12 MV', t: 'int' },
      num: { d: '每页返回数量' },
      p: { d: '页码，从 1 开始' },
      source: { d: '搜索来源（0 默认）' },
      support_dolby: { d: '是否支持杜比：0 否 / 1 是' },
      file_format: { d: '音频文件格式（264 = mp3 高品）' },
      max_file_type: { d: '最高音质类型（50 默认）' },
      exclude_types: { d: '排除类型（空 = 不排除；可选）' },
    },
  },
  'opi:fcg_music_custom_get_smartbox.fcg': {
    desc: '搜索联想词（输入框实时下拉建议）',
    params: { w: { d: '输入的关键词，必填', req: true } },
  },
  'opi:fcg_music_custom_get_hotkeylist.fcg': {
    desc: '热搜词列表（搜索页热门搜索 / 各分类热搜）',
    params: {
      mod: { d: '热搜模块：1 默认 / 2 另一组 / 3 返回空', en: '1 热门 / 2 分类 / 3 空' },
      t: { d: '热搜类型列表（逗号分隔）', en: '0,2,1,5,6,9' },
    },
  },
  'opi:fcg_music_custom_query_singer_list.fcg': {
    desc: '搜索 → 歌手索引（按关键词匹配歌手、分页）',
    params: {
      query: { d: '歌手关键词，必填', req: true },
      page: { d: '页码，从 1 开始' },
      page_size: { d: '每页数量' },
    },
  },
  'opi:fcg_music_custom_get_song_info_batch.fcg': {
    desc: '批量歌曲信息（歌曲详情、歌手、专辑、音质、播放地址开关）',
    note: 'song_id 必须单个数值（传数组报 ret=100003）；no_url=0 时返回播放 URL。',
    params: {
      song_id: { d: '歌曲 ID（数值，必填；传数组报 100003）', req: true, t: 'int' },
      song_mid: { d: '歌曲 mid（可空，与 song_id 二选一）' },
      no_url: { d: '是否不返回播放地址：1 不返回 / 0 返回' },
      player_status: { d: '播放状态（1 = 正在播放）' },
      song_token: { d: '歌曲播放 token（可空，需高音质时传）' },
    },
  },
  'opi:fcg_music_custom_get_lyric.fcg': {
    desc: '歌词（普通 LRC + 逐字 QRC，播放页歌词 / 翻译 / 罗马音）',
    params: {
      song_id: { d: '歌曲 ID（与 song_mid 二选一）' },
      song_mid: { d: '歌曲 mid' },
      qrc_no_enc: { d: '逐字歌词是否加密：0 不加密 / 1 加密' },
    },
  },
  'opi:fcg_music_custom_get_album_detail.fcg': {
    desc: '专辑详情（专辑信息 + 歌曲列表，支持分页 / 排序 / 收藏状态）',
    note: 'page 与 size 必须传，否则 ret=100500；歌曲字段是 songlist。',
    params: {
      album_id: { d: '专辑 ID（与 album_mid 二选一）', req: true },
      album_mid: { d: '专辑 mid（可空）' },
      page: { d: '歌曲列表页码，从 0 开始' },
      size: { d: '每页歌曲数' },
      fav_state: { d: '是否返回收藏状态：1 需要 / 0 不需要' },
      sort_by: { d: '排序字段（-3 默认）' },
      begin: { d: '起始序号（0）' },
      begin_song_id: { d: '从某歌曲 ID 开始（可选）' },
      sort_conf: { d: '排序配置（2 默认）' },
      extr_info_key: { d: '扩展信息 key（可空）' },
      token: { d: '播放 token（可空）' },
    },
  },
  'opi:fcg_music_custom_get_songlist_detail.fcg': {
    desc: '歌单详情（封面、标题、创建者、歌曲列表 song_list、播放量）',
    note: '歌单 ID 参数名是 dissid（不是 diss_id）；音乐字段是 song_list。',
    params: {
      dissid: { d: '歌单 ID，必填', req: true, t: 'int' },
      page: { d: '歌曲列表页码，从 0 开始' },
      page_size: { d: '每页歌曲数（50）' },
      pagemode: { d: '分页模式：0 普通 / 1 另一种' },
      source: { d: '来源（0 默认）' },
      lastUpdateTime: { d: '上次更新时间戳（0 = 全量）' },
      passback: { d: '透传字段（可空）' },
    },
  },
  'opi:fcg_music_custom_individual_radio.fcg': {
    desc: '个性电台（按场景返回推荐歌曲列表，可换一批）',
    params: {
      scene: { d: '电台场景：0 默认 / 1 / 2（不同场景返回不同歌曲）', en: '0 默认 / 1 / 2' },
    },
  },
  'opi:fcg_music_custom_get_area.fcg': {
    desc: '内容专区（推荐页专题：歌单 / 歌曲 / MV 货架）',
    note: 'id 仅 660 / 661 / 565 实测可用；695 黑胶专区要求 types 含 1005/1006；其它报 ret=10002。',
    params: {
      id: { d: '专区 ID', en: '660 / 661 / 565 可用；695 需黑胶 types', t: 'int' },
      types: { d: '内容类型列表（逗号分隔，1004 歌曲 / 1006 / 1005 黑胶）', en: '1004,1006,1005' },
    },
  },
  'opi:fcg_music_get_cdn_config.fcg': {
    desc: 'CDN 配置（音频 / 图片加速域名列表、是否新域名、协议）',
    params: {
      guid: { d: '设备 GUID（16 位十六进制，抓包值）' },
      use_new_domain: { d: '是否使用新域名：1 是 / 0 否' },
      protocol: { d: '协议：1 https / 0 http' },
      use_ipv6: { d: '是否使用 IPv6（可选，0/1）' },
    },
  },
  'opi:fcg_music_get_ocs_config.fcg': {
    desc: '音效 / OCS 配置（全景声、音效开关、切歌行为）',
    params: {},
  },
  'opi:fcg_music_custom_get_toplist_info.fcg': {
    desc: '排行榜详情（榜单名称、更新日期、歌曲列表、播放量，支持分页）',
    params: {
      top_id: { d: '榜单 ID', en: '26 热歌 / 62 飙升 / 27 新歌 / 4 流行指数 / 57 喜力电音 / 5 内地 / 59 香港 / 61 台湾 / 58 说唱 / 65 国风 / 108 美国公告 / 3 欧美 …', t: 'int' },
      page: { d: '页码，从 0 开始' },
      page_size: { d: '每页歌曲数（50）' },
    },
  },
  'opi:fcg_music_custom_get_toplist.fcg': {
    desc: '排行榜分类列表（4 组 23 个榜：巅峰榜 / 地区榜 / 特色榜 / 全球榜）',
    params: {},
  },
  'opi:fcg_music_custom_get_songlist_meta.fcg': {
    desc: '歌单分类：cmd=1 返回全部分类（推荐/热门/主题/场景/心情/年代/流派/语种）；cmd=2 返回某分类下的歌单列表',
    note: 'cmd=1 无参数；cmd=2 必须带 category_id；cmd=0 报 2001，catgory 非法报 2005。',
    params: {
      cmd: { d: '操作类型', en: '1 全部分类 / 2 分类下歌单' },
      category_id: { d: '分类标签 ID（仅 cmd=2 需要；如 100823 推荐 / 59 经典老歌 / 32 夜店）', t: 'int' },
      size: { d: '每页歌单数（仅 cmd=2）' },
      page: { d: '页码，从 0 开始（仅 cmd=2）' },
    },
  },
  'opi:GetSquareTab': {
    desc: '歌单广场顶部 Tab（推荐 / 互动歌单 / AI 歌单 / 说唱 / 国风 / 私藏 / 流行 / 摇滚）',
    params: {},
  },
  'opi:fcg_music_custom_get_songlist_square.fcg': {
    desc: '歌单广场列表（按分类 / 分页返回推荐歌单）',
    params: {
      page: { d: '页码，从 0 开始（不传默认 0）' },
      size: { d: '每页数量（不传默认 10）' },
      category_id: { d: '分类 ID（可选，如 59；不传为默认广场）', t: 'int' },
    },
  },
  'opi:fcg_music_custom_get_category_page.fcg': {
    desc: '内容分类页（儿童 / 听书 / 播客 三大入口）',
    params: {},
  },
  'opi:fcg_music_get_scene_songlist_category.fcg': {
    desc: '场景歌单分类（心情 / 场景等分组标签）',
    params: {},
  },
  'opi:fcg_music_custom_get_singer_list.fcg': {
    desc: '歌手列表 / 分类（按地区、流派、首字母、类型筛选 + 分页）',
    params: {
      area: { d: '地区', en: '-100 全部 / 2 华语 / 3 韩语 / 4 日语 / 5 欧美 / 6 其他（1 返回空）', t: 'int' },
      genre: { d: '流派', en: '-100 全部 / 1..6 各流派', t: 'int' },
      index: { d: '首字母索引', en: 'hot 热门 / A-Z' },
      type: { d: '歌手类型', en: '-100 全部 / 0 男 / 1 女 / 2 组合', t: 'int' },
      page_num: { d: '页码，从 1 开始' },
    },
  },
  'opi:fcg_music_custom_get_singer_info.fcg': {
    desc: '歌手详情（资料 + 歌曲列表 songlist、歌曲总数 song_sum、收藏状态 fav_state）',
    params: {
      singer_mid: { d: '歌手 mid，必填（如 0025NhlN2yWrP4 周杰伦）', req: true },
      singer_id: { d: '歌手 ID（与 singer_mid 二选一，通常传 0）' },
      num_per_page: { d: '每页歌曲数（100 最大）' },
      page_index: { d: '歌曲列表页码，从 0 开始' },
      order: { d: '歌曲排序：0 默认 / 1 热门（2+ 报 100803）', en: '0 默认 / 1 热门' },
      fav_state: { d: '是否返回收藏状态：0 不需要 / 1 需要' },
      wiki: { d: '是否返回歌手百科：0 不需要 / 1 需要' },
    },
  },
  'opi:fcg_music_custom_get_singer_album.fcg': {
    desc: '歌手专辑列表（分页 + 排序）',
    params: {
      singer_mid: { d: '歌手 mid，必填', req: true },
      singer_id: { d: '歌手 ID（通常传 0）' },
      num_per_page: { d: '每页专辑数（50）' },
      page_index: { d: '页码，从 0 开始' },
      order: { d: '排序：0 最新 / 1 最热（2+ 报 101601）', en: '0 最新 / 1 最热' },
    },
  },
  'opi:fcg_music_custom_get_mv_toplist.fcg': {
    desc: 'MV 榜单（MV 热门列表，无参即返回）',
    params: {},
  },
  'opi:fcg_music_custom_get_mv_info.fcg': {
    desc: 'MV 详情与播放地址（mv_list 含蓝光 / HQ / 超清 / 标清 URL、时长、封面）',
    params: {
      mv_vid: { d: 'MV 的视频 ID（如 t0013t82hr3），必填', req: true },
      format: { d: '视频格式（264 / 140 / 132 / 96 / 320 实测均可用）', en: '264 / 140 / 132 / 96 / 320' },
      maxFileType: { d: '最高清晰度类型（50 默认）' },
      dolby: { d: '是否杜比：0 否 / 1 是' },
    },
  },
  'opi:fcg_music_custom_fav_mv.fcg': {
    desc: '收藏 / 取消收藏 MV（写操作，需登录）',
    note: '会真实修改账号收藏：cmd=0 收藏、cmd=1 取消收藏。',
    params: {
      cmd: { d: '操作：0 收藏 / 1 取消收藏', en: '0 收藏 / 1 取消' },
      idType: { d: 'ID 类型（0 = vid）' },
      list: { d: 'MV 的 vid，必填', req: true },
    },
  },
  'opi:fcg_music_custom_list_my_fav_mvs.fcg': {
    desc: '「我的收藏 → MV」列表（需登录）',
    params: {
      page: { d: '页码，从 0 开始' },
      size: { d: '每页数量（20）' },
    },
  },
  'opi:fcg_music_custom_get_fav_singerlist.fcg': {
    desc: '「我的收藏 → 歌手」关注列表（需登录）',
    params: {
      page: { d: '页码，从 0 开始' },
      size: { d: '每页数量（20）' },
    },
  },
  'opi:fcg_music_custom_fav_singer.fcg': {
    desc: '关注 / 取消关注歌手（写操作，需登录）',
    note: '会真实修改账号关注：cmd=1 关注、cmd=2 取消关注；cmd=0 报 10101。',
    params: {
      cmd: { d: '操作：1 关注 / 2 取消关注', en: '1 关注 / 2 取消' },
      singer_ids: { d: '歌手 ID（逗号分隔多个），必填', req: true },
    },
  },
  'opi:fcg_fav_album_opt.fcg': {
    desc: '收藏 / 取消收藏专辑（写操作，需登录）',
    note: '参数名是 albumIds（逗号分隔）；用 album_id / album_mid 会报 106001。',
    params: {
      cmd: { d: '操作：1 收藏 / 2 取消收藏', en: '1 收藏 / 2 取消' },
      albumIds: { d: '专辑 ID（逗号分隔多个），必填', req: true },
    },
  },
  'opi:fcg_music_custom_oper_song_of_mylike_songlist.fcg': {
    desc: '收藏 / 取消收藏歌曲（「喜欢」歌单，写操作，需登录）',
    note: 'cmd=1 收藏、cmd=2 取消；cmd=0 报 100419。',
    params: {
      cmd: { d: '操作：1 收藏 / 2 取消收藏', en: '1 收藏 / 2 取消' },
      song_ids: { d: '歌曲 ID，必填', req: true },
      song_mids: { d: '歌曲 mid（可空）' },
      song_types: { d: '歌曲类型（可空）' },
    },
  },
  'opi:fcg_music_custom_oper_song_of_songlist.fcg': {
    desc: '加入歌单 / 从歌单移除歌曲（写操作，需登录）',
    params: {
      cmd: { d: '操作：1 加入歌单 / 2 从歌单移除', en: '1 加入 / 2 移除' },
      song_ids: { d: '歌曲 ID，必填', req: true },
      dissid: { d: '目标歌单 ID，必填（cmd=1/2 都需要）', req: true },
      song_mids: { d: '歌曲 mid（可空）' },
      song_types: { d: '歌曲类型（可空）' },
    },
  },
  'opi:fcg_get_fav_album_list.fcg': {
    desc: '「我的收藏 → 专辑」列表（需登录）',
    note: '实测仅 type=0 返回 albums，type=1/2 返回空数组。',
    params: {
      type: { d: '收藏类型（0 专辑；1/2 实测为空）', en: '0 专辑', t: 'int' },
      limit: { d: '每页数量（抓包 200）' },
      offset: { d: '起始偏移（0）' },
    },
  },
  'opi:fcg_get_long_audio_fav_list.fcg': {
    desc: '「我的收藏 → 有声」列表（需登录）',
    params: {
      type: { d: '类型（抓包 2）', t: 'int' },
      limit: { d: '每页数量（抓包 500）' },
      offset: { d: '起始偏移（0）' },
    },
  },
  'opi:fcg_music_custom_get_play_recently.fcg': {
    desc: '「我的 → 最近播放」列表（需登录）',
    note: 'type 1 全部 / 2 歌曲 / 3 专辑 / 4 歌单 / 6 MV / 12 其他，返回 data.all / song / album 等。',
    params: {
      type: { d: '内容类型', en: '1 全部 / 2 歌曲 / 3 专辑 / 4 歌单 / 6 MV / 12 其他' },
      updateTime: { d: '上次更新时间（0 = 全量）' },
    },
  },
  'opi:fcg_music_custom_get_songlist_self.fcg': {
    desc: '「我的歌单」自建 / 收藏歌单列表（需登录）',
    params: {},
  },
  'opi:fcg_music_custom_oper_songlist_square.fcg': {
    desc: '歌单广场：cmd=3 广场列表 / cmd=1 收藏歌单 / cmd=2 取消收藏歌单',
    note: 'cmd=1 / 2 为写操作，会真实修改账号；需登录。',
    params: {
      cmd: { d: '操作类型', en: '3 广场列表 / 1 收藏歌单 / 2 取消收藏歌单' },
      dissid: { d: '歌单 ID（cmd=1/2 必填；cmd=3 可空）' },
    },
  },
  'opi:fcg_music_custom_buy_record.fcg': {
    desc: '购买记录（专辑 / 单曲购买历史，需登录）',
    params: {
      pageToken: { d: '分页 token（首次传 1）' },
      tag: { d: '类型：1 专辑 / 2 单曲', en: '1 专辑 / 2 单曲' },
    },
  },
  'opi:fcg_music_custom_get_otherplat_listeninglist.fcg': {
    desc: '其他平台听歌记录 / 迁移歌单（需登录）',
    params: {},
  },
  'opi:fcg_music_custom_get_therapy_list.fcg': {
    desc: '疗愈 / 助眠列表（场景歌单）',
    params: {},
  },
  'opi:fcg_music_rpc_green_vip_info.fcg': {
    desc: '绿钻 / 会员信息（需登录）',
    params: {
      need_acct_info: { d: '是否需要账号信息：1 需要 / 0 不需要' },
    },
  },
  'opi:fcg_music_custom_report_play_recently.fcg': {
    desc: '上报最近播放（播放行为埋点，写操作需登录）',
    params: {
      id: { d: '歌曲 ID，必填', req: true },
      type: { d: '播放类型：2 歌曲 / 6 MV', en: '2 歌曲 / 6 MV' },
      auxillary_id: { d: '附属 ID（专辑 ID，可选）' },
    },
  },
  'opi:fcg_music_custom_report_listening_music.fcg': {
    desc: '上报收听时长（播放进度埋点，写操作需登录）',
    params: {
      PauseFlag: { d: '是否暂停："false" / "true"' },
      PlayList: { d: '当前播放列表歌曲 ID（逗号分隔）' },
      RemainingTime: { d: '剩余时长（毫秒）' },
      Songid: { d: '当前歌曲 ID' },
      Songmid: { d: '当前歌曲 mid' },
      SongPlayTime: { d: '已播放时长（毫秒）' },
      Songtype: { d: '歌曲类型（13 = 本地/普通）' },
      speed: { d: '播放倍速（1.0）' },
    },
  },
  'opi:fcg_music_oauth_get_accesstoken.fcg': {
    desc: '刷新 access_token（登录态续期）',
    note: 'cmd=refreshToken 时必须同时带 qqmusic_refresh_token 与 qqmusic_access_token：缺 refresh_token 返回 ret=-4 invalid argument，令牌已失效返回 ret=-13 empty data。成功后返回新的 encryptString（token 包）。应用内大约每 30 分钟续期一次。',
    params: {
      cmd: { d: '固定 refreshToken', en: 'refreshToken' },
      qqmusic_refresh_token: { d: '刷新令牌（取自登录/上次刷新的 refresh_token，需去掉 "A@" 前缀）', req: true },
      qqmusic_access_token: { d: '当前 access_token（与会话绑定，缺失会报 invalid argument）', req: true },
    },
  },
  'opi:fcg_music_report_iot_device_info.fcg': {
    desc: '上报 IoT 设备信息，返回设备评分（modelscore / level / credibility）',
    note: 'deviceInfo 是 JSON 字符串（不是对象），包含 rom、主板、内存、主频、屏幕密度等终端画像；缺失时服务端返回空 ret。',
    params: {
      deviceInfo: { d: '设备信息 JSON 字符串（androidrom / board / maxram / cpufrequency / screendensity 等）', t: 'string', req: true },
    },
  },

  // ═════════════ opi-post：开放平台 POST（{cgi:{opi_cmd,…},comm:{…}}）═════════════
  'opi:IotCommerceListSoundQualityInfos': {
    desc: '音质档位列表（标准 / 高品 / 无损 / Hi-Res 等，含所需会员等级）',
    params: {},
  },
  'opi:GetCommerceGlobalConf': {
    desc: '商业化全局配置（开关 / 客户端参数）',
    params: {},
  },
  'opi:GetPlayerStyleList': {
    desc: '播放器装扮 / 播放样式列表（默认播放器、沉浸歌词等）',
    note: 'id 与 type 需配对：1000002 + type=0（默认播放样式）、8000001 + type=1（沉浸歌词）；不匹配报 10489344 / 10489351。',
    params: {
      id: { d: '样式 ID', en: '1000002 默认 / 8000001 沉浸歌词', t: 'int' },
      type: { d: '样式类型', en: '0 播放样式 / 1 沉浸歌词', t: 'int' },
    },
  },
  'opi:IotCommerceQueryUnblockInfo': {
    desc: '播放拦截提示（歌曲不可播时返回限制原因 / 引导弹窗）',
    params: {
      blockID: { d: '拦截 ID（0）' },
      bizType: { d: '业务类型（1 = 歌曲播放）' },
      code: { d: '错误码（0）' },
      access: { d: '权限标记（0）' },
      cOrder: { d: '订单号（可空）' },
      unplayCode: { d: '不可播原因码（2）' },
      bizID: { d: '业务 ID（歌曲 ID，如 1340103）' },
      darkMode: { d: '深色模式：0 否 / 1 是' },
      scene: { d: '场景（可空）' },
    },
  },
  'opi:ListMemberGuideItems': {
    desc: '会员引导项（按页面位置返回会员权益引导卡片）',
    params: {
      params: { d: '位置数组，如 [{position:1}]；可一次传多个 position' },
    },
  },
  'opi:ListPopupQueue': {
    desc: '首页弹窗队列（开屏 / 活动弹窗配置）',
    params: {
      scene: { d: '弹窗场景', en: 'homepage_cold_start 首页冷启动' },
      extra: { d: '扩展对象：{disableCarActivityIDs: []} 禁用活动 ID' },
    },
  },
  'opi:GetSearchEntryConf': {
    desc: '搜索入口配置（搜索框占位词、默认标签）',
    params: {
      scene: { d: '场景（可选，实测无影响）' },
      source: { d: '来源（可选，实测无影响）' },
    },
  },
  'opi:GetSimpleTrackInfoForSdkInit': {
    desc: 'SDK 初始化曲目信息（播放地址 / 音质 / 封面）',
    params: {
      song_id: { d: '歌曲 ID 数组（如 [1340103]）', req: true },
      player_status: { d: '播放状态（0）' },
      simple_mode: { d: '精简模式：1 是 / 0 否' },
    },
  },
  'opi:GetCommerceCardInfo': {
    desc: '会员卡信息（会员状态 / 套餐卡片，需登录）',
    params: {
      upgrade: { d: '是否升级信息：0 否 / 1 是' },
      upgradeNum: { d: '升级数量（0）' },
    },
  },
  'opi:IotCommerceRegisterPushDeviceInfo': {
    desc: '注册推送设备（推送开关 / 设备 token，需登录）',
    params: {
      qqmusic: { d: 'QQ 音乐推送配置对象 {optype, enablePush, deviceToken}' },
    },
  },
  'opi:GetAIDJSongText': {
    desc: 'AI 伴听：歌词解说文本（按会话 + 歌曲）',
    params: {
      sessionId: { d: 'AI 会话 UUID（与 AIDJAiAssist 同会话）' },
      songId: { d: '歌曲 ID，必填', req: true },
    },
  },
  'opi:GetAiDJSongTTS': {
    desc: 'AI 伴听：解说文本转 TTS 语音（返回音频 URL）',
    params: {
      text: { d: '要朗读的解说文本，必填', req: true },
    },
  },
  'opi:AIDJAiAssist': {
    desc: 'AI 伴听：对话问答（返回 respMsg.msgId 供轮询消息分片）',
    params: {
      userMsgText: { d: '用户提问（空字符串 = 继续/首次）' },
      sessionID: { d: 'AI 会话 UUID' },
      option: { d: '选项对象 {context:{intent:"continue"}}' },
    },
  },
  'opi:PollAIDJAiAssistMessageChunk': {
    desc: 'AI 伴听：轮询消息分片（流式返回回答）',
    note: 'msgID 模板为 __AUTO__：平台自动调用 AIDJAiAssist 获取，需会话有效。',
    params: {
      msgID: { d: '消息 ID（来自 AIDJAiAssist 的 respMsg.msgId）', req: true },
      lastChunkIdx: { d: '上次收到的分片序号（0 = 从头）' },
      abortReason: { d: '中止原因（0 正常）' },
    },
  },
  'opi:GetAlgorithmPlConf': {
    desc: '经典专区「经典推荐」卡片（AI 算法位，返回 5 张卡片及其代表歌曲）',
    params: {
      placeholder: { d: '算法位标识，固定 aiPlayList', en: 'aiPlayList' },
    },
  },
  'opi:GetPremiumAlbumList': {
    desc: '经典专区「至臻专辑」：不传 tags 返回 4 组分类标签 + 默认专辑列表；传 tags 按所选标签筛选专辑列表',
    note: 'tags 元素格式「分类id:子标签id」如 ["6:11"] 格莱美 / ["6:11","53:919"] 格莱美+00年代 / ["53:920"] 10年代 / ["1:7"] Pop；order 0 默认 / 1 最新 / 2 最热；pageIndex 从 0 起，has_more=1 还有下一页；tags 元素缺冒号会报 10493448。',
    params: {
      pageIndex: { d: '页码，从 0 开始' },
      pageSize: { d: '每页专辑数（20）' },
      order: { d: '排序', en: '0 默认 / 1 最新 / 2 最热', t: 'int' },
      tags: { d: '筛选标签数组，元素格式 "分类id:子标签id"（可选；不传/空数组 = 不过滤）；分组：6 奖项 / 53 年代 / 10 语种 / 1 流派', t: 'string[]' },
    },
  },
  'opi:GetSingerSecondPageTopFromOPI': {
    desc: '歌手二级页头部（新专辑 newAlbumInfo + 常听歌手 oftenListenSingerList，需登录）',
    params: {
      posFlag: { d: '位置标记（0 / 1 / 2 / 3 实测均返回同样结构，抓包为 2）', en: '2 默认' },
    },
  },
  'opi:fcg_music_custom_sdk_get_qr_code.fcg': {
    desc: '生成扫码登录二维码：返回 sdk_qr_code（二维码原始内容）与 auth_code（轮询凭证），用于车机版扫码登录第一步',
    note: '返回 { ret:0, sdk_qr_code:"https://y.qq.com/m/client/iot_authorize/?a=10012&c=<auth_code>&type=universal&lid=10012&chid=10049404", auth_code, wx_qrcode_image:"" }。sdk_qr_code 是链接不是图片，需自行渲染成二维码让手机扫；auth_code 有效期约 5 分钟，过期需重新生成。匿名可调（无需登录态）。',
    params: {
      qqmusic_dev_name: { d: '调用方包名（车机版固定 com.tencent.qqmusiccar）', en: 'com.tencent.qqmusiccar' },
      qqmusic_package_name: { d: '同 qqmusic_dev_name，SDK 会同时带两个', en: 'com.tencent.qqmusiccar' },
      qqmusic_encrypt_auth: { d: '授权参数 JSON 字符串：response_type 固定 code，callbackUrl 为授权回跳域名', en: '{"response_type":"code","callbackUrl":"https://y.qq.com"}' },
      qqmusic_qrcode_type: { d: '二维码类型', en: 'universal 通用授权链接', t: 'string' },
    },
  },
  'opi:fcg_music_custom_qrcode_auth_poll.fcg': {
    desc: '扫码状态轮询：用生成二维码拿到的 auth_code 查询「未扫码 / 已扫码待确认 / 登录成功并下发 code」',
    note: '状态机实测：ret=-11 + msg="pls scan qrcode first." → 未扫码；ret=-11 + msg="wait user auth" → 已扫码、等手机端点确认；ret=0 + msg="OK" + encryptString="code-…" → 登录成功，把该 code 交给 fcg_music_oauth_get_accesstoken.fcg 的 cmd=getToken 换 token。App 轮询间隔约 1 秒，二维码刷一次会并行轮询多个 auth_code。',
    params: {
      qqmusic_openid_authCode: { d: '生成二维码接口返回的 auth_code（auh-… 开头）', req: true, en: 'auh-XXXXXXXXXXXX' },
      qqmusic_openid_appId: { d: '开放平台 app_id，固定 10012（缺该字段服务端返回 ret=-1 invalid argument）', en: '10012', t: 'int', req: true },
    },
  },
  'opi:fcg_music_oauth_get_accesstoken.fcg/getToken': {
    desc: '用扫码成功得到的 code 换取 access_token（登录流程最后一步）；日常续期用 cmd=refreshToken',
    note: 'cmd=getToken 搭配 code=code-…（来自轮询响应 encryptString）；cmd=refreshToken 搭配 refresh_token=…。两者都返回 encryptString，是 Base64 的 AES-256-CBC/PKCS5Padding 密文（key=ASCII 1193d9b982f817689b7d4b70f3a15adf，IV=key 前 16 字节），解密后为 JSON：qqmusic_access_token / qqmusic_refresh_token / qqmusic_open_id / music_id / app_id / login_type / expireTime / refresh_token_expireTime / scan_app。拿到 access_token 后所有业务接口的 comm 都带 qqmusic_access_token + qqmusic_open_id + login_type=5 + user_login_type=6。',
    params: {
      cmd: { d: '操作类型', en: 'getToken（首次登录换 token） / refreshToken（续期）', t: 'string', req: true },
      code: { d: '扫码成功后轮询响应里的 encryptString（cmd=getToken 时必填）', en: 'code-XXXXXXXXXXXX' },
      refresh_token: { d: '刷新令牌（cmd=refreshToken 时必填）' },
    },
  },
  'opi:fcg_music_rpc_green_vip_info.fcg': {
    desc: '绿钻/会员信息 + 用户资料：返回各类 VIP 标记与到期时间，以及 nick_name（昵称）、head_img_url（头像）',
    note: '登录后最先调用的用户信息接口，「我的」页头部昵称与头像即取自此处。关键字段：green_vip_flag（绿钻）/ super_green_vip_flag（超级会员）/ huge_vip_flag（豪华绿钻）/ year_huge_vip_flag（年费豪华绿钻）/ icur_level（等级）/ nick_name / head_img_url / userinfo_ui（会员图标列表）。need_acct_info=1 才会返回账号信息。',
    params: {
      need_acct_info: { d: '是否返回账号信息（昵称/头像/会员图标），1 = 返回', en: '1 是', t: 'int' },
    },
  },
};

module.exports = D;
