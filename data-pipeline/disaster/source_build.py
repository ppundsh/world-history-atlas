# 人為災害地圖：建築物與橋梁等結構物的倒塌事故（由 make_json.py 合併）。欄位說明見 make_json.py。
# 收錄設計、施工、改建或維護失當造成的倒塌；地震、洪水等天災本身造成的不收，只收經查認定為人為缺失者（例如維冠金龍大樓）。
# 死亡人數依英文維基百科「List of structural failures and collapses」與各事故條目。
E = []
def ev(**k): E.append(k)

ev(id='eitai', c='build', dt='1807-09-20', lon=139.788, lat=35.678, sh='c:0.4', sz=3,
   zh='永代橋崩落', en='Collapse of the Eitai Bridge', ja='永代橋崩落事故',
   dzh='江戶深川八幡祭時，大批人潮擠上年久失修的永代橋，橋身中段崩落，落水者眾多，是史上死亡最多的橋梁事故之一。', den='During the Fukagawa Hachiman festival in Edo, crowds packed the poorly maintained Eitai Bridge until its middle span gave way: one of the deadliest bridge failures ever.',
   dead='500–2000', mzh='', men='', rzh='隅田川永代橋', ren='Eitai Bridge over the Sumida', wzh='永代橋', wen='Eitai Bridge', wja='永代橋')
ev(id='angers', c='build', dt='1850-04-16', lon=-0.556, lat=47.474, sh='c:0.4', sz=2,
   zh='昂熱吊橋崩塌', en='Angers Bridge collapse', ja='アンジェ吊橋崩落事故',
   dzh='一營法軍在暴風中列隊通過昂熱的巴斯-謝納吊橋，鏽蝕的錨固纜索斷裂，橋面墜入曼恩河。', den='A battalion of French soldiers was marching over the Basse-Chaîne suspension bridge in Angers in a storm when its corroded anchor cables broke and the deck fell into the Maine.',
   dead='226', mzh='', men='', rzh='曼恩河上的吊橋', ren='The suspension bridge over the Maine', wzh='', wen='Angers Bridge')
ev(id='taybridge', c='build', dt='1879-12-28', lon=-2.988, lat=56.437, sh='c:1', sz=1,
   zh='泰河大橋崩塌', en='Tay Bridge disaster', ja='テイ橋崩落事故',
   dzh='蘇格蘭鄧迪的泰河鐵路橋在強風中中段倒塌，一列客車連人帶車墜入河中，無人生還；調查認定設計與施工均有缺陷。', den='The central spans of the Tay rail bridge at Dundee fell in a gale while a passenger train was crossing; no one survived. The inquiry found faults in both design and construction.',
   dead='約 75', mzh='', men='', rzh='泰河鐵路橋中段', ren='The central spans of the bridge', wzh='泰河大橋', wen='Tay Bridge disaster')
ev(id='quebecbridge', c='build', dt='1907-08-29', lon=-71.288, lat=46.746, sh='c:0.6', sz=1,
   zh='魁北克大橋施工倒塌', en='Quebec Bridge collapse (1907)', ja='ケベック橋崩落事故',
   dzh='興建中的魁北克大橋南懸臂因設計時低估自重而壓垮，正在橋上的工人隨鋼構墜入聖羅倫斯河。', den='The south cantilever of the Quebec Bridge, then being built, buckled under a weight underestimated in its design and fell into the St Lawrence with the men working on it.',
   dead='75', mzh='', men='', rzh='聖羅倫斯河上的施工段', ren='The section under construction over the St Lawrence', wzh='魁北克大橋', wen='Quebec Bridge')
ev(id='knickerbocker', c='build', dt='1922-01-28', lon=-77.042, lat=38.922, sh='c:0.3', sz=1,
   zh='尼克博克劇院屋頂坍塌', en='Knickerbocker Theatre disaster', ja='ニッカボッカー劇場崩落事故',
   dzh='華盛頓特區大雪後，尼克博克劇院平屋頂承受積雪重量坍塌，壓在正在看電影的觀眾身上。', den='After a heavy snowfall in Washington, D.C., the flat roof of the Knickerbocker Theatre collapsed under the snow onto the audience watching a film.',
   dead='98', mzh='133 人受傷', men='133 injured', rzh='劇院', ren='The theatre', wzh='', wen='Knickerbocker Theatre (Washington, D.C.)')
ev(id='silverbridge', c='build', dt='1967-12-15', lon=-82.140, lat=38.845, sh='c:0.5', sz=1, det=1,
   zh='銀橋倒塌', en='Silver Bridge collapse', ja='シルバー橋崩落事故',
   dzh='俄亥俄河上的銀橋在下班車潮中，因一根眼桿鏈的細小裂縫斷裂而整座倒塌。', den='The Silver Bridge over the Ohio collapsed in rush-hour traffic when a single eyebar with a tiny crack broke.',
   dead='46', mzh='', men='', rzh='俄亥俄河上的橋', ren='The bridge over the Ohio', wzh='', wen='Silver Bridge')
ev(id='wawoo', c='build', dt='1970-04-08', lon=126.938, lat=37.553, sh='c:0.3', sz=1, det=1,
   zh='臥牛公寓倒塌', en='Wawoo Apartment collapse', ja='臥牛アパート崩壊事故',
   dzh='首爾麻浦區新建的臥牛市民公寓因偷工減料，完工四個月就整棟倒塌。', den='The newly built Wawoo civic apartment block in Mapo, Seoul, collapsed four months after completion because of skimped construction.',
   dead='34', mzh='', men='', rzh='公寓', ren='The apartment block', wzh='', wen='Wawoo Apartment collapse')
ev(id='corralejas', c='build', dt='1980-01-20', lon=-75.40, lat=9.30, sh='c:0.3', sz=2,
   zh='辛塞萊霍鬥牛看台倒塌', en='Sincelejo corralejas stand collapse', ja='シンセレホ闘牛場スタンド崩壊事故',
   dzh='哥倫比亞辛塞萊霍鬥牛節時，臨時搭建的木造看台超載倒塌。', den='During the bullfighting festival in Sincelejo, Colombia, the temporary wooden stands collapsed under too many spectators.',
   dead='200+', mzh='', men='', rzh='臨時看台', ren='The temporary stands', wzh='', wen='')
ev(id='hyatt', c='build', dt='1981-07-17', lon=-94.583, lat=39.085, sh='c:0.3', sz=2,
   zh='凱悅酒店空橋坍塌', en='Hyatt Regency walkway collapse', ja='ハイアット・リージェンシー空中通路崩落事故',
   dzh='堪薩斯城凱悅酒店中庭舞會時，兩層懸吊空中走道因施工時更改吊桿接頭設計而塌落，是美國史上死亡最多的非蓄意結構倒塌。', den='During a tea dance in the atrium of the Kansas City Hyatt Regency, two suspended walkways fell because the hanger connection had been changed during construction: the deadliest non-deliberate structural collapse in US history.',
   dead='114', mzh='216 人受傷', men='216 injured', rzh='酒店中庭', ren='The hotel atrium', wzh='', wen='Hyatt Regency walkway collapse')
ev(id='newworld', c='build', dt='1986-03-15', lon=103.856, lat=1.311, sh='c:0.3', sz=1, det=1,
   zh='新世界酒店倒塌', en='Collapse of Hotel New World', ja='ホテル・ニューワールド崩壊事故',
   dzh='新加坡實龍崗路的六層樓新世界酒店，因結構設計漏算建築自重，整棟在一分鐘內倒塌。', den='The six-storey Hotel New World on Serangoon Road, Singapore, collapsed within a minute; its structural design had left out the building\'s own weight.',
   dead='33', mzh='', men='', rzh='大樓', ren='The building', wzh='', wen='Collapse of Hotel New World')
ev(id='royalplaza', c='build', dt='1993-08-13', lon=102.10, lat=14.97, sh='c:0.3', sz=2,
   zh='皇家廣場酒店倒塌', en='Royal Plaza Hotel collapse', ja='ロイヤル・プラザ・ホテル崩壊事故',
   dzh='泰國呵叻的皇家廣場酒店因違規加蓋樓層超出結構負荷而倒塌。', den='The Royal Plaza Hotel in Nakhon Ratchasima, Thailand, collapsed after extra floors were added beyond what its structure could carry.',
   dead='137', mzh='', men='', rzh='酒店', ren='The hotel', wzh='', wen='Royal Plaza Hotel collapse')
ev(id='seongsu', c='build', dt='1994-10-21', lon=127.035, lat=37.538, sh='c:0.4', sz=1,
   zh='聖水大橋倒塌', en='Seongsu Bridge disaster', ja='聖水大橋崩落事故',
   dzh='首爾漢江上的聖水大橋在早上尖峰時段中段斷落，公車與汽車墜入江中；原因是銲接不良與維護不足。', den='A span of Seoul\'s Seongsu Bridge over the Han fell in the morning rush hour, taking a bus and cars into the river; poor welding and neglected maintenance were to blame.',
   dead='32', mzh='', men='', rzh='漢江上的橋', ren='The bridge over the Han', wzh='聖水大橋', wen='Seongsu Bridge disaster')
ev(id='sampoong', c='build', dt='1995-06-29', lon=127.012, lat=37.498, sh='c:0.4', sz=3,
   zh='三豐百貨公司倒塌', en='Sampoong Department Store collapse', ja='三豊百貨店崩壊事故',
   dzh='首爾瑞草區的三豐百貨公司因擅自變更用途、加建與削減柱子等違法改建，營業中整棟南側在二十秒內倒塌，是韓國承平時期死亡最多的事故。', den='Illegal alterations — a change of use, added loads and thinned columns — brought down the south wing of Seoul\'s Sampoong Department Store in about twenty seconds while it was open: South Korea\'s deadliest peacetime disaster.',
   dead='502', mzh='937 人受傷', men='937 injured', rzh='百貨公司', ren='The department store', wzh='三豐百貨公司倒塌事故', wen='Sampoong Department Store collapse')
ev(id='qijiang', c='build', dt='1999-01-04', lon=106.65, lat=29.03, sh='c:0.3', sz=1, det=1,
   zh='綦江彩虹橋垮塌', en='Qijiang Rainbow Bridge collapse', ja='綦江虹橋崩落事故',
   dzh='重慶綦江縣的人行彩虹橋啟用不到三年就整座垮塌，調查揭露施工品質低劣與官員受賄。', den='The Rainbow footbridge in Qijiang, Chongqing, collapsed less than three years after it opened; the inquiry found shoddy construction and bribed officials.',
   dead='40', mzh='', men='', rzh='綦江上的人行橋', ren='The footbridge over the Qijiang', wzh='', wen='')
ev(id='transvaal', c='build', dt='2004-02-14', lon=37.531, lat=55.616, sh='c:0.3', sz=1, det=1,
   zh='德蘭士瓦水上樂園屋頂坍塌', en='Transvaal Park collapse', ja='トランスヴァール・パーク屋根崩落事故',
   dzh='莫斯科德蘭士瓦室內水上樂園的薄殼屋頂坍塌，壓在戲水的遊客身上。', den='The shell roof of the Transvaal Park indoor water park in Moscow fell onto the swimmers below.',
   dead='28', mzh='', men='', rzh='水上樂園', ren='The water park', wzh='', wen='Transvaal Park')
ev(id='katowice', c='build', dt='2006-01-28', lon=19.003, lat=50.272, sh='c:0.3', sz=1,
   zh='卡托維治展覽館屋頂坍塌', en='Katowice Trade Hall roof collapse', ja='カトヴィツェ見本市会場屋根崩落事故',
   dzh='波蘭卡托維治國際展覽館舉辦賽鴿展時，積雪未清的屋頂坍塌；設計缺陷與管理者未除雪都被追究。', den='The roof of the Katowice International Fair hall fell during a racing-pigeon show under uncleared snow; design flaws and the operators\' failure to clear the snow were both blamed.',
   dead='65', mzh='', men='', rzh='展覽館', ren='The exhibition hall', wzh='', wen='Katowice Trade Hall roof collapse')
ev(id='i35w', c='build', dt='2007-08-01', lon=-93.245, lat=44.979, sh='c:0.4', sz=1, det=1,
   zh='I-35W 密西西比河大橋倒塌', en='I-35W Mississippi River bridge collapse', ja='I-35W ミシシッピ川橋崩落事故',
   dzh='明尼亞波利斯州際公路大橋在傍晚車潮中倒塌；設計時的節點板過薄，加上鋪面與施工材料加重。', den='The interstate bridge in Minneapolis fell in evening traffic: gusset plates too thin from the design, with resurfacing and construction materials adding weight.',
   dead='13', mzh='', men='', rzh='密西西比河上的橋', ren='The bridge over the Mississippi', wzh='', wen='I-35W Mississippi River bridge')
ev(id='sasago', c='build', dt='2012-12-02', lon=138.85, lat=35.62, sh='c:0.5', sz=1, det=1,
   zh='笹子隧道天花板崩落', en='Sasago Tunnel collapse', ja='笹子トンネル天井板落下事故',
   dzh='中央自動車道笹子隧道的混凝土天花板約 140 公尺落下，壓住通行車輛；吊掛螺栓老化而檢查不足。', den='About 140 m of the concrete ceiling of the Sasago Tunnel on the Chūō Expressway fell onto passing cars; the anchor bolts had aged without proper inspection.',
   dead='9', mzh='', men='', rzh='隧道', ren='The tunnel', wzh='', wen='Sasago Tunnel', wja='笹子トンネル天井板落下事故')
ev(id='ranaplaza', c='build', dt='2013-04-24', lon=90.258, lat=23.846, sh='c:0.4', sz=3,
   zh='熱那廣場倒塌', en='Rana Plaza collapse', ja='ラナ・プラザ崩落事故',
   dzh='孟加拉薩瓦的八層熱那廣場前一天已出現裂縫，成衣工廠仍要工人上工，大樓早上整棟倒塌，是史上死亡最多的建築結構倒塌之一，推動全球成衣業的工廠安全協議。', den='Cracks had appeared in the eight-storey Rana Plaza in Savar, Bangladesh, the day before, yet its garment factories ordered workers in; the building collapsed that morning. One of the deadliest structural failures ever, it led to the garment industry\'s factory-safety accords.',
   dead='1134', mzh='約 2,500 人受傷', men='About 2,500 injured', rzh='大樓', ren='The building', wzh='', wen='Rana Plaza collapse')
ev(id='synagogue', c='build', dt='2014-09-12', lon=3.286, lat=6.601, sh='c:0.3', sz=2,
   zh='拉哥斯萬國會堂教會賓館倒塌', en='Synagogue Church building collapse', ja='ラゴス教会宿泊棟崩壊事故',
   dzh='奈及利亞拉哥斯萬國會堂教會的賓館在加建樓層後倒塌，死者多是來自南非的信徒；驗屍官認定結構設計與施工有缺失。', den='The guesthouse of the Synagogue Church of All Nations in Lagos collapsed after floors were added; most of the dead were pilgrims from South Africa. The coroner found faults in its structural design and construction.',
   dead='116', mzh='', men='', rzh='教會賓館', ren='The church guesthouse', wzh='', wen='Synagogue Church building collapse')
ev(id='meccacrane', c='build', dt='2015-09-11', lon=39.826, lat=21.422, sh='c:0.3', sz=2,
   zh='麥加大清真寺起重機倒塌', en='2015 Mecca crane collapse', ja='メッカ・クレーン倒壊事故',
   dzh='朝覲前夕，麥加大清真寺擴建工地的履帶起重機在強風中倒向清真寺內；調查認定起重機未依規定收臂。', den='On the eve of the Hajj, a crawler crane at the Great Mosque\'s expansion works fell into the mosque in high winds; the inquiry found it had not been stowed as required.',
   dead='111', mzh='394 人受傷', men='394 injured', rzh='大清真寺', ren='The Great Mosque', wzh='', wen='2015 Mecca crane collapse')
ev(id='weiguan', c='build', dt='2016-02-06', lon=120.255, lat=23.000, sh='c:0.3', sz=2,
   zh='維冠金龍大樓倒塌', en='Collapse of the Weiguan Jinlong building', ja='維冠金龍大楼倒壊事故',
   dzh='美濃地震時，台南永康的維冠金龍大樓整棟倒塌，同一地區其他建物大多無恙；法院認定建商偷工減料、結構設計不良，建商與技師被判刑。', den='In the Meinong earthquake the Weiguan Jinlong building in Yongkang, Tainan, toppled while most buildings around it stood. The courts found the builder had skimped on construction and the structure was badly designed; builder and engineers were jailed.',
   dead='115', mzh='', men='', rzh='大樓', ren='The building', wzh='維冠金龍大樓', wen='Weiguan Jinlong building')
ev(id='vivekananda', c='build', dt='2016-03-31', lon=88.353, lat=22.587, sh='c:0.3', sz=1, det=1,
   zh='加爾各答高架橋倒塌', en='Vivekananda Flyover collapse', ja='コルカタ高架道路崩落事故',
   dzh='加爾各答興建中的維韋卡南達高架道路一段倒塌，壓在下方繁忙的街道上。', den='A section of the Vivekananda Flyover under construction in Kolkata fell onto the busy street below.',
   dead='27', mzh='', men='', rzh='高架橋', ren='The flyover', wzh='', wen='Vivekananda Flyover collapse')
ev(id='morandi', c='build', dt='2018-08-14', lon=8.889, lat=44.426, sh='c:0.5', sz=1,
   zh='莫蘭迪橋倒塌', en='Ponte Morandi collapse', ja='モランディ橋崩落事故',
   dzh='義大利熱那亞的莫蘭迪高架橋在暴雨中一段倒塌，車輛墜落；鋼索長年鏽蝕而維護不足，營運商高層受審。', den='A section of the Morandi viaduct in Genoa fell in a rainstorm, taking vehicles with it; its stays had corroded for years with too little maintenance, and the operator\'s executives were put on trial.',
   dead='43', mzh='', men='', rzh='波切韋拉河谷上的高架橋', ren='The viaduct over the Polcevera valley', wzh='莫蘭迪橋', wen='Ponte Morandi')
ev(id='xinjia', c='build', dt='2020-03-07', lon=118.604, lat=24.937, sh='c:0.3', sz=1, det=1,
   zh='泉州欣佳酒店倒塌', en='Collapse of Xinjia Express Hotel', ja='泉州欣佳酒店倒壊事故',
   dzh='福建泉州作為新冠隔離點的欣佳酒店，因違法加建樓層而倒塌，壓住隔離中的人。', den='The Xinjia Express Hotel in Quanzhou, Fujian, used as a COVID-19 quarantine site, collapsed because of illegally added floors, trapping the people quarantined there.',
   dead='29', mzh='', men='', rzh='酒店', ren='The hotel', wzh='', wen='Collapse of Xinjia Express Hotel')
ev(id='surfside', c='build', dt='2021-06-24', lon=-80.122, lat=25.881, sh='c:0.3', sz=1,
   zh='瑟夫賽德公寓倒塌', en='Surfside condominium collapse', ja='サーフサイド・マンション崩壊事故',
   dzh='佛羅里達州瑟夫賽德的十二層公寓尚普蘭南塔在半夜部分倒塌；幾年前的檢查已警告泳池平台下的結構嚴重受損。', den='Champlain Towers South, a twelve-storey condominium in Surfside, Florida, partly collapsed in the night; an inspection years earlier had warned of major structural damage under the pool deck.',
   dead='98', mzh='', men='', rzh='公寓', ren='The condominium', wzh='', wen='Surfside condominium collapse')
ev(id='changsha', c='build', dt='2022-04-29', lon=112.83, lat=28.35, sh='c:0.3', sz=1, det=1,
   zh='長沙自建房倒塌', en='Changsha building collapse', ja='長沙自建住宅倒壊事故',
   dzh='湖南長沙望城區一棟違法加建、改作出租住宿與商用的自建房倒塌。', den='A self-built house in Wangcheng, Changsha, illegally enlarged and let out as lodgings and shops, collapsed.',
   dead='54', mzh='', men='', rzh='自建房', ren='The building', wzh='', wen='2022 Changsha building collapse')
ev(id='morbi', c='build', dt='2022-10-30', lon=70.840, lat=22.819, sh='c:0.3', sz=2,
   zh='莫爾比吊橋斷落', en='Morbi bridge collapse', ja='モルビ吊橋崩落事故',
   dzh='印度古吉拉特邦莫爾比的百年人行吊橋整修後重新開放才幾天，擠滿遊客時纜索斷裂墜入河中；整修時未更換鏽蝕的主纜。', den='Days after reopening from renovation, the century-old footbridge at Morbi, Gujarat, packed with visitors, snapped and fell into the river; its corroded cables had not been replaced.',
   dead='135–141', mzh='', men='', rzh='馬丘河上的吊橋', ren='The bridge over the Machchhu', wzh='', wen='Morbi bridge collapse')
ev(id='jetset', c='build', dt='2025-04-08', lon=-69.949, lat=18.461, sh='c:0.3', sz=2,
   zh='Jet Set 夜店屋頂坍塌', en='Jet Set nightclub roof collapse', ja='ジェットセット・ナイトクラブ屋根崩落事故',
   dzh='多明尼加聖多明哥的 Jet Set 夜店在演唱會進行中屋頂坍塌，死者包括政治人物與前職棒選手。', den='The roof of the Jet Set nightclub in Santo Domingo fell during a concert; among the dead were a politician and former baseball players.',
   dead='236', mzh='', men='', rzh='夜店', ren='The nightclub', wzh='', wen='Jet Set nightclub roof collapse')
