'use strict';
// 本地测试平台的内置参数模板（完全自包含：不依赖 scripts/smoke_api.js，也不需要任何环境变量）
// anon: true  = 无登录凭证也能拿到数据（实测结论，见 data/test_report.json 与 README）
// anon: false = 需要登录态/动态上下文，平台里仍可手工点开尝试，失败通常会返回 ret=11108 / code=1000
// 动态占位符：__NOW__ = 当前毫秒时间戳；__AUTO__ = 由平台自动准备（订单 ID / AI msgID）

const T = {};

// ───────────── car-cgi：车机专属模块（u6 + cgiKey + zzc，全部匿名可用）─────────────
T['music.qqmusicCar.HomePageSvr/GetNavTabConf'] = { anon: true, title: '顶部导航 Tab', param: {} };
T['music.qqmusicCar.HomePageSvr/GetRecmPageConfV3'] = { anon: true, title: '推荐页配置', param: {} };
T['music.qqmusicCar.AdvertConfSvr/GetAdvertConf'] = { anon: true, title: '广告位配置', param: {} };
T['music.qqmusicCar.MinePageSvr/GetMineConfV3'] = { anon: true, title: '我的页配置', param: {} };
T['music.qqmusicCar.UniteConfSvr/GetUniteConfV3'] = { anon: true, title: '统一配置', param: {} };
T['music.qqmusicCar.UniteConfSvr/GetTextConf'] = { anon: true, title: '文案配置', param: {} };
T['music.qqmusicCar.UniteConfSvr/GetOrnamentConf'] = { anon: true, title: '装扮中心配置', param: { type: 0 } };
T['music.qqmusicCar.HifiPageSvr/Get51AlbumInfo'] = { anon: true, title: '全景声 5.1 专辑', param: { offset: 0, num: 5 } };
T['music.qqmusicCar.SingerInfoSvr/GetSingerInfo'] = { anon: true, title: '歌手信息', param: { singer_mid: '004Nd1Ks0sVf8b' } };
T['music.longRadioCar.LongRadioCarContent/GetChannelPage'] = { anon: true, title: '听书频道页', param: { categoryId: '7', channelId: '11', page: 1 } };
T['music.longRadioCar.LongRadioCarCategoryRelationServer/getFstClsInfo'] = { anon: true, title: '听书一级分类', param: {} };
T['music.longRadioCar.LongRadioCarCategoryRelationServer/getSndClsInfo'] = {
  anon: true, title: '听书二级分类+筛选', param: { fst_id: 1198, snd_id: 1203, sort_type: 5, begin: 0, number: 5, filters: [] },
};
T['music.longRadioCar.LongRadioCarModule/GetModuleContentPage'] = { anon: true, title: '听书模块内容', param: { moduleId: 142, page: 1 } };
T['music.longRadioCar.LongRadioCarToplist/LongRadioCarGetTop'] = { anon: true, title: '听书榜单', param: { topId: 4013, subId: 1198 } };
T['UniteConfig.UniteConfigRead/GetUniteConfig'] = { anon: true, title: '统一配置(原始)', param: { timestamp: '__NOW__', ct: 26, cv: 3190002 } };

// ───────────── u6-musics：车机会员中心 H5（h5Cgi，需 tmp_token）─────────────
T['music.vipsalecgi.CarCashierCgi/GetCarVipCashier'] = {
  anon: true, title: '会员收银台', param: { thirdPartyChannelID: '10049404', priceOfferGroupIDs: [1000127], reportSource: 'jqy_car_apk', channelFilter: 1 },
};
T['music.salecgi.ScanOrderCgi/PlaceScanOrder'] = {
  anon: true, title: '创建扫码订单', param: {
    offerID: 'car_hhlz_1328362', activityIDs: [], businessType: 2,
    extra: { carChannelID: '10049404', timestamp: '1798597840', sign: '1509c986ab277735', after_payment: '{}', platform: '1' },
  },
};
T['music.salecgi.ScanOrderCgi/GetScanOrderState'] = { anon: true, title: '扫码订单状态', param: { scanOrderID: '__AUTO__' } };
T['music.salecgi.ScanOrderCgi/GetScanOrder'] = { anon: true, title: '扫码订单详情', param: { scanOrderID: '__AUTO__' } };
T['music.shortUrl.sUrl/LongToShort'] = {
  anon: true, title: '长链转短链/二维码', param: {
    longUrl: 'https://y.qq.com/m/basic/client/carvip/home/index.html', token: 'backdoor',
    expire: 864000, needQRCode: 1, qrParam: { size: 150, margin: 1, format: 1 },
  },
};
T['userInfo.BaseUserInfoServer/get_user_baseinfo_v2'] = {
  anon: false, title: '用户基础信息', param: { euin: 'NevioiEz7i4*' },
};

// ───────────── opi-get：开放平台 GET（x-qyopi-sign 自动签名）─────────────
T['opi:fcg_music_custom_search.fcg'] = {
  anon: true, title: '搜索歌曲', param: { w: '周杰伦', t: 0, num: 10, p: 1, source: 0, support_dolby: 0, file_format: 264, max_file_type: 50 },
};
T['opi:fcg_music_custom_get_smartbox.fcg'] = { anon: true, title: '搜索联想', param: { w: '周杰伦' } };
T['opi:fcg_music_custom_get_hotkeylist.fcg'] = { anon: true, title: '热搜词', param: { mod: 1, t: '0,2,1,5,6,9' } };
T['opi:fcg_music_custom_query_singer_list.fcg'] = { anon: true, title: '歌手索引', param: { query: '周杰伦', page: 1, page_size: 10 } };
T['opi:fcg_music_custom_get_song_info_batch.fcg'] = { anon: true, title: '歌曲信息批量', param: { song_id: 1340103, no_url: 1, player_status: 1 } };
T['opi:fcg_music_custom_get_lyric.fcg'] = { anon: true, title: '歌词', param: { song_id: 371951260, song_mid: '001jiVJZ45D0Ee', qrc_no_enc: 0 } };
T['opi:fcg_music_custom_get_album_detail.fcg'] = { anon: true, title: '专辑详情', param: { album_id: 13210184, page: 0, size: 1, fav_state: 1 } };
T['opi:fcg_music_custom_get_songlist_detail.fcg'] = { anon: true, title: '歌单详情', param: { dissid: 2384797268, page: 0, page_size: 50, pagemode: 0, source: 0 } };
T['opi:fcg_music_custom_individual_radio.fcg'] = { anon: true, title: '个性电台', param: { scene: 0 } };
T['opi:fcg_music_custom_get_area.fcg'] = { anon: true, title: '内容专区', param: { id: 661, types: '1004,1006,1005' } };
T['opi:fcg_music_get_cdn_config.fcg'] = { anon: true, title: 'CDN 配置', param: { guid: '0000000014b1d70c000001a2b14a061a', use_new_domain: 1, protocol: 1 } };
T['opi:fcg_music_get_ocs_config.fcg'] = { anon: true, title: '音效/OCS 配置', param: {} };
T['opi:fcg_music_custom_get_toplist_info.fcg'] = { anon: true, title: '排行榜详情', param: { page_size: 50, page: 0, top_id: 26 } };
T['opi:fcg_music_custom_get_toplist.fcg'] = { anon: true, title: '排行榜分类列表', param: {} };
T['opi:fcg_music_custom_get_songlist_meta.fcg'] = { anon: true, title: '歌单全部分类(cmd=1)/分类歌单(cmd=2)', param: { cmd: 1 } };
T['opi:GetSquareTab'] = { anon: true, title: '歌单广场 Tab', param: {} };
T['opi:fcg_music_custom_get_songlist_square.fcg'] = { anon: true, title: '歌单广场列表', param: {} };
T['opi:fcg_music_custom_get_category_page.fcg'] = { anon: true, title: '内容分类页(儿童/听书/播客)', param: {} };
T['opi:fcg_music_get_scene_songlist_category.fcg'] = { anon: true, title: '场景歌单分类(心情等)', param: {} };
T['opi:fcg_music_custom_get_singer_list.fcg'] = { anon: true, title: '歌手列表/分类', param: { area: -100, page_num: 1, genre: -100, index: 'hot', type: -100 } };
T['opi:fcg_music_custom_get_singer_info.fcg'] = { anon: true, title: '歌手详情(含歌曲列表)', param: { fav_state: 0, wiki: 0, page_index: 0, singer_id: 0, singer_mid: '0025NhlN2yWrP4', num_per_page: 100, order: 1 } };
T['opi:fcg_music_custom_get_singer_album.fcg'] = { anon: true, title: '歌手专辑列表', param: { page_index: 0, singer_id: 0, singer_mid: '0025NhlN2yWrP4', num_per_page: 50, order: 0 } };
T['opi:fcg_music_custom_get_mv_toplist.fcg'] = { anon: true, title: 'MV 榜单', param: {} };
T['opi:fcg_music_custom_get_mv_info.fcg'] = { anon: true, title: 'MV 详情/播放地址', param: { format: 264, maxFileType: 50, mv_vid: 't0013t82hr3', dolby: 0 } };

// 写操作（需登录态）
T['opi:fcg_music_custom_fav_mv.fcg'] = { anon: false, title: '收藏/取消收藏 MV', param: { cmd: 0, idType: 0, list: 't0013t82hr3' } };
T['opi:fcg_music_custom_list_my_fav_mvs.fcg'] = { anon: false, title: '收藏的 MV 列表', param: { page: 0, size: 20 } };
T['opi:fcg_music_custom_get_fav_singerlist.fcg'] = { anon: false, title: '收藏(关注)的歌手列表', param: { page: 0, size: 20 } };
T['opi:fcg_music_custom_fav_singer.fcg'] = { anon: false, title: '关注/取消关注歌手', param: { cmd: 1, singer_ids: '4558' } };
T['opi:fcg_fav_album_opt.fcg'] = { anon: false, title: '收藏/取消收藏专辑', param: { cmd: 1, albumIds: '1853998' } };
T['opi:fcg_music_custom_oper_song_of_mylike_songlist.fcg'] = { anon: false, title: '收藏/取消收藏歌曲(喜欢)', param: { cmd: 1, song_ids: '102209103', song_mids: '', song_types: '' } };
T['opi:fcg_music_custom_oper_song_of_songlist.fcg'] = { anon: false, title: '加入歌单/从歌单移除', param: { cmd: 1, song_ids: '9063002', song_mids: '', song_types: '', dissid: '2354674548' } };

T['opi:fcg_get_fav_album_list.fcg'] = { anon: false, title: '我的收藏-专辑', param: { limit: 20, offset: 0, type: 2 } };
T['opi:fcg_get_long_audio_fav_list.fcg'] = { anon: false, title: '我的收藏-有声', param: { limit: 20, offset: 0, type: 2 } };
T['opi:fcg_music_custom_get_play_recently.fcg'] = { anon: false, title: '最近播放', param: { type: 1, updateTime: 0 } };
T['opi:fcg_music_custom_get_songlist_self.fcg'] = { anon: false, title: '我的歌单', param: {} };
T['opi:fcg_music_custom_oper_songlist_square.fcg'] = { anon: false, title: '歌单广场列表/收藏歌单', param: { cmd: 3, dissid: '' } };
T['opi:fcg_music_custom_buy_record.fcg'] = { anon: false, title: '购买记录', param: { pageToken: 1, tag: 1 } };
T['opi:fcg_music_custom_get_otherplat_listeninglist.fcg'] = { anon: false, title: '其他平台听歌记录', param: {} };
T['opi:fcg_music_custom_get_therapy_list.fcg'] = { anon: false, title: '疗愈/助眠', param: {} };
T['opi:fcg_music_rpc_green_vip_info.fcg'] = {
  anon: false, title: '绿钻信息 + 用户资料（昵称/头像）',
  note: '登录后最先调用的用户信息接口：除绿钻/超级会员/豪华绿钻等各类 VIP 标记与到期时间外，还直接返回 nick_name（昵称）与 head_img_url（头像）——车机版「我的」头部头像昵称就来自这里。',
  param: { need_acct_info: 1 },
};
T['opi:fcg_music_custom_report_play_recently.fcg'] = { anon: false, title: '上报最近播放', param: { id: 371951260, type: 2 } };
T['opi:fcg_music_custom_report_listening_music.fcg'] = {
  anon: false, title: '上报收听时长', param: {
    PauseFlag: 'false', PlayList: '371951260,', RemainingTime: '180000',
    Songid: '371951260', Songmid: '001jiVJZ45D0Ee', SongPlayTime: '180000', Songtype: '13', speed: '1.0',
  },
};
T['opi:fcg_music_oauth_get_accesstoken.fcg'] = {
  anon: false, title: '刷新 access_token',
  note: 'cmd=refreshToken 时必带 qqmusic_refresh_token（refresh_token 去掉 "A@" 前缀后的值）与 qqmusic_access_token；两者缺任一个服务端返回 ret=-4 invalid argument / ret=-13 empty data。返回的 encryptString 是新 token 包。',
  param: { cmd: 'refreshToken', qqmusic_refresh_token: '__REFRESH_TOKEN__', qqmusic_access_token: '__ACCESS_TOKEN__' },
};
T['opi:fcg_music_report_iot_device_info.fcg'] = {
  anon: true, title: '上报 IoT 设备信息',
  note: '车机启动时上报终端画像（rom/board/内存/主频/屏幕等），服务端返回 modelscore/level/credibility 设备评分。参数是一个 JSON 字符串 deviceInfo（不是对象），缺它服务端返回空 ret。',
  param: {
    deviceInfo: '{"androidrom":"PD2344","androidverison":"15","avaram":2775,"board":"V2344A","channelid":"10049404","cpubrand":"unknown","cpucorecount":4,"cpufrequency":24000,"cpumodel":"unknown","device":"PD2344","deviceid":"c9d9e73b128f7008fa45967b10001921ac1a","hardware":"vivo","haswebview":-1,"int1":-1,"int2":-1,"level":-1,"manufacturer":"vivo","maxram":3932,"model":"V2344A","ostype":26,"product":"PD2344","score":-1,"screendensity":1.75,"screenrate":60,"string1":"vivo","string2":"fail","support64":1}',
  },
};

// ───────────── 扫码登录流程（匿名：生成二维码 / 扫码轮询 / 换 token）─────────────
T['opi:fcg_music_custom_sdk_get_qr_code.fcg'] = {
  anon: true, title: '生成扫码登录二维码',
  note: '返回 sdk_qr_code（二维码内容，需自行渲染成二维码图片）与 auth_code（后续轮询凭证，有效期约 5 分钟）；qqmusic_qrcode_type=universal 表示通用授权链接。',
  param: {
    qqmusic_dev_name: 'com.tencent.qqmusiccar',
    qqmusic_package_name: 'com.tencent.qqmusiccar',
    qqmusic_encrypt_auth: '{"response_type":"code","callbackUrl":"https://y.qq.com"}',
    qqmusic_qrcode_type: 'universal',
  },
};
T['opi:fcg_music_custom_qrcode_auth_poll.fcg'] = {
  anon: false, title: '扫码状态轮询',
  note: '把上一步返回的 auth_code 作为 qqmusic_openid_authCode 传入（qqmusic_openid_appId 固定 10012，缺了会报 ret=-1 invalid argument）；ret=-11 且 msg="pls scan qrcode first." 未扫码 / msg="wait user auth" 已扫码待手机确认 / ret=0 且返回 encryptString="code-…" 登录成功，再用该 code 换 token。App 约 1 秒轮询一次。',
  param: { qqmusic_openid_authCode: '__AUTH_CODE__', qqmusic_openid_appId: 10012 },
};
T['opi:fcg_music_oauth_get_accesstoken.fcg/getToken'] = {
  anon: false, title: '用 code 换取 access_token',
  note: 'cmd=getToken&code=<扫码成功后拿到的 code-…>；返回 encryptString（AES 加密的 token 包，含 access_token/refresh_token/open_id/expires_in）。业务请求改用 cmd=refreshToken + refresh_token。需先完成扫码流程拿到有效 code，未扫码时调用会报「查询RPC配置出错」。',
  param: { cmd: 'getToken', code: '__CODE__' },
};

// ───────────── opi-post：开放平台 POST（{cgi:{opi_cmd,…},comm:{…}}）─────────────
T['opi:IotCommerceListSoundQualityInfos'] = { anon: true, title: '音质档位列表', param: {} };
T['opi:GetCommerceGlobalConf'] = { anon: true, title: '商业化全局配置', param: {} };
T['opi:GetPlayerStyleList'] = { anon: true, title: '播放器装扮列表', param: { id: 8000001, type: 1 } };
T['opi:IotCommerceQueryUnblockInfo'] = {
  anon: true, title: '播放拦截提示', param: { blockID: 0, bizType: 1, code: 0, access: 0, cOrder: '', unplayCode: 2, bizID: 1340103, darkMode: 0, scene: '' },
};
T['opi:ListMemberGuideItems'] = { anon: true, title: '会员引导项', param: { params: [{ position: 1 }] } };
T['opi:ListPopupQueue'] = { anon: true, title: '首页弹窗队列', param: { extra: { disableCarActivityIDs: [] }, scene: 'homepage_cold_start' } };
T['opi:GetSearchEntryConf'] = { anon: true, title: '搜索入口配置', param: {} };
T['opi:GetSimpleTrackInfoForSdkInit'] = { anon: true, title: 'SDK 初始化曲目', param: { song_id: [1340103], player_status: 0, simple_mode: 1 } };

T['opi:GetCommerceCardInfo'] = { anon: false, title: '会员卡信息', param: { upgrade: 0, upgradeNum: 0 } };
T['opi:IotCommerceRegisterPushDeviceInfo'] = { anon: false, title: '注册推送设备', param: { qqmusic: { optype: 1, enablePush: '1', deviceToken: '0' } } };
T['opi:GetAIDJSongText'] = { anon: false, title: 'AI 伴听歌词解说', param: { sessionId: '00000000-0000-0000-0000-000000000000', songId: 371951260 } };
T['opi:GetAiDJSongTTS'] = { anon: false, title: 'AI 伴听 TTS', param: { text: '测试' } };
T['opi:AIDJAiAssist'] = {
  anon: false, title: 'AI 伴听对话', param: { userMsgText: '', sessionID: '00000000-0000-0000-0000-000000000000', option: { context: { intent: 'continue' } } },
};
T['opi:PollAIDJAiAssistMessageChunk'] = { anon: false, title: 'AI 伴听消息轮询', param: { abortReason: 0, lastChunkIdx: 0, msgID: '__AUTO__' } };
T['opi:GetAlgorithmPlConf'] = { anon: true, title: '经典推荐卡片(AI 算法位)', param: { placeholder: 'aiPlayList' } };
T['opi:GetPremiumAlbumList'] = {
  anon: true, title: '经典专区 至臻专辑(分类标签+筛选专辑列表)', param: { pageIndex: 0, pageSize: 20, order: 0 },
  note: '不传 tags=返回 4 组分类标签(tags: 奖项/年代/语种/流派) + 默认专辑列表；传 tags=["分类id:子标签id"] 即按所选标签筛选专辑（如 ["6:11"] 格莱美 / ["6:11","53:919"] 格莱美+00年代 / ["53:920"] 10年代 / ["1:7"] Pop）；order 0 默认 / 1 最新 / 2 最热；pageIndex 从 0 起，has_more=1 表示还有下一页；tags 元素缺冒号（如 ["11"]）会报 10493448',
};
T['opi:GetSingerSecondPageTopFromOPI'] = { anon: false, title: '歌手二级页头部(新专辑/常听歌手)', param: { posFlag: 2 } };

module.exports = T;
