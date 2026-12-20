# Work and talk in Chinese IT companies, for a foreign developer (focus Hangzhou), state of 2025–2026

**How to read these notes**
- Collected 2026-12-20. The web-search quota ran out midway, so later material comes from pages opened directly. The Gaps sections matter.
- Labels: **[RULE]** law or official notice; **[REPORT]** what people or media say; **[OLD + year]** before 2025; **[SNIPPET]** seen only in a search-result summary, page not opened.
- V2EX (a programmers' forum) is anonymous and self-selected. Commenters there say themselves that people who really work long hours post less.
- Pages were read through an automatic extractor. Re-check any quote against the link before printing it verbatim.
- Lines marked **(composed)** are natural Chinese written by the note author for the course. They are NOT quotes from a source.

## Plan assumptions: verdicts

### Takeaway
Four of the seven scenes are well supported (1, 5, 6, 7), each needing one correction. Two are partly supported (2, 3). One (4) is plausible but no source was found.

### Cited Findings

**(1) Writes to her lead in chat that she is sick, will not come today, will finish tomorrow: TRUE, add two steps**
- A developer woke on a Friday with a bad throat, messaged the team lead directly on WeChat and took the day off (2025-11) — [V2EX 1173418](https://www.v2ex.com/t/1173418)
- Real message quoted from a court case: "我今天不舒服，请假". The employee then sent medical certificates. The company ignored him and fired him for absence; the court ruled the firing illegal (events 2023, article 2026-12-09) — [中工网/光明网](https://m.gmw.cn/2026-12/09/content_1304593469.htm)
- Missing step 1: the formal request. One commenter's former firm gave 12 sick days a year; you applied in the OA system and the boss agreed — [V2EX 1173418](https://www.v2ex.com/t/1173418)
- Missing step 2: proof, which varies a lot. One firm wants a hospital certificate only when paid sick leave exceeds three days in a row; another wants proof of a hospital registration (挂号证明) — [V2EX 1173418](https://www.v2ex.com/t/1173418). One Beijing employer demanded a note even for half a day [OLD 2020] — [V2EX 638254](https://v2ex.com/t/638254)

**(2) Lead introduces her on day one by name, country and profession: PARTLY TRUE**
- Best-evidenced form is a short self-introduction. Forum formula [OLD 2021]: "我叫 xx，是新来的 xx 开发，请大家多指教". Others say keep it short, nobody listens, and they will ask your name again in a few days — [V2EX 784637](https://www.v2ex.com/t/784637)
- The same thread imagines colleagues asking "叫啥，哪儿人", so origin is a natural question — [V2EX 784637](https://www.v2ex.com/t/784637)
- Digital part: the newcomer is added to the department group automatically and a bot can post a welcome with @mentions (vendor text, 2025-12-29) — [Feishu](https://www.feishu.cn/content/article/7589190588059094235)
- A manager-led introduction ("请进来见见我们的团队成员吧") was found only in a phrasebook, not in a lived account — [QQ阅读](https://appbook.qq.com/read/1049927164/8)

**(3) New hires sit an internal exam on code-security rules: PARTLY TRUE**
- New-hire information-security exams do exist. Titles found: "中软国际-新员工信息安全与网络安全考试2025" and "2023-电信与AIoT业务线-新员工入职信息安全考试" [SNIPPET; both pages returned errors] — [CSDN 148606038](https://blog.csdn.net/qq_39566401/article/details/148606038), [CSDN 144733701](https://blog.csdn.net/xiaoxin_666/article/details/144733701)
- Topics shown in search summaries: sending company files out when leaving, office-network rules, phishing mail asking for passwords, personal data, penalties, checking open-source components for vulnerabilities [SNIPPET] — same two links
- So it is mainly **information security** (信息安全考试), with code as one part. No source was found for Alibaba or NetEase, for a pass mark, or for "no pass, no repository access".

**(4) Late for the morning call, joins from the metro: NOT CONFIRMED (plausible)**
- No account of joining a stand-up from the metro was found. Indirect support: daily morning stand-ups exist, and several people say they are partly a tool against lateness ("为了防止他们迟到") [OLD 2019] — [V2EX 623908](https://www.v2ex.com/t/623908)
- Joining a meeting by phone is technically normal: Feishu meetings work from computer, phone, browser or dial-in — [Wikipedia 飞书](https://zh.wikipedia.org/wiki/飞书)

**(5) Asks for two extra days before a holiday, lead asks her to stay until the release: TRUE in type**
- Adding annual leave (年假) to a holiday is common. Some managers limit it: "节后禁止请假" (Spring Festival 2026) — [V2EX 1187485](https://v2ex.com/t/1187485)
- One firm: "节前节后 1 周原则上不允许请假" (2025-01) — [V2EX 1106689](https://www.v2ex.com/t/1106689)
- [RULE] The employer schedules annual leave by work needs, "并考虑职工本人意愿", so a request to move the dates is lawful — [年休假条例 Art. 5](https://zh.wikisource.org/wiki/职工带薪年休假条例)
- The exact reason "stay until the release" was not found as a quoted case.

**(6) Payment breaks after a release, two colleagues argue, she proposes reading the logs first: TRUE for the argument, CORRECT THE ORDER**
- The argument is a standing joke: "前端说后端接口有问题。后端说前端参数不对。查了一下午。发现接口地址写错了。" — [掘金沸点](https://juejin.cn/pin/7681491301079908403)
- Professional order for a live failure: restore service first (止血: rollback, switch off, degrade), then find the cause. Alibaba Cloud's guide: "先止血恢复、再定位原因" [SNIPPET, 2023] — [Alibaba Cloud](https://developer.aliyun.com/article/1232065)
- A Java engineering handbook says the same: report to the lead at once, roll back if that is known to help, keep the evidence (保留现场), then read the logs — [Pragmatic Java Engineer](https://rowkey-books.gitbook.io/pragmatic-java-engineer/online-debug)
- For a live payment bug the convincing line is "roll back first, then read the logs together". "Logs first" fits a test environment or the period after rollback.

**(7) Offline hackathon where strangers form a team: TRUE**
- "参赛者甚至可以在开赛后临时组队" (2026-09-04) — [Xinhua](https://www.news.cn/tech/20260904/5d1c73b2b3b844f3b0d6b1e8d6c399bf/c.html)
- The Hangzhou–Ningbo–Wenzhou AI hackathon (Nov 2026; the report covers the Ningbo stop) began with an ice-breaker and team forming on Saturday morning, then closed development, two days and one night [SNIPPET] — [ifeng](https://tech.ifeng.com/c/8xix0GB9TMQ)
- Not universal. At one long event many came alone or with ready teams — [ifeng, 2026-11-23](https://tech.ifeng.com/c/8yEAXVzsF6Z). A Shenzhen event matched teams online weeks earlier ("线上自由匹配组队") — [CSDN](https://damodev.csdn.net/6a43d8d610ee7a33f28527f3.html)

### Inferences
- Scene 1 works best as: message → lead says rest well → request in the app → photo of the note if asked.
- Scene 2: lead says one sentence, she says three, then a welcome in the group chat.
- Scene 4 can stay, but as the author's invention, not a documented habit.

### Gaps
- Scenes 2, 4 and the code-access part of 3 need a native speaker who works in IT.

## Tools and chat etiquette

### Takeaway
DingTalk and Feishu show the sender who has read a message, so silence is visible. Short confirmations are expected, and tone is judged by tiny signals: 收到 versus 好, 辛苦了 to a boss, the 🙂 face.

### Cited Findings

**Which app**
- Forum view (2025-07): Feishu preferred inside the company ("对内协作飞书更加好用"); WeCom (企业微信) valued for clients, because contacts stay with the firm when staff leave; DingTalk praised less — [V2EX 1145243](https://www.v2ex.com/t/1145243)
- DingTalk: read/unread marks; DING alerts by app, SMS or phone call; check-in; approval flows for leave, travel and expenses — [Wikipedia DingTalk](https://en.wikipedia.org/wiki/DingTalk)
- Feishu: read/unread marks; 加急 (urgent) by pop-up, SMS or call; shared calendar; meetings with transcripts (飞书妙记) — [Wikipedia 飞书](https://zh.wikipedia.org/wiki/飞书)

**Read receipts**
- 2026 essay by a former DingTalk product manager: "消息一旦映入眼帘，你就欠了一个回复。" When an AI feature marked messages as read automatically, users protested: "怎么直接已读了？！" The boss refused a change because it would harm the sender ("这会损害发信人的利益") — [界面](https://www.jiemian.com/article/14550713.html)
- Instant replies as a performance: they signal "我在，我重视，我愿意配合" (2026-11-28) — [虎嗅](https://www.huxiu.com/article/4909213.html)

**Number of groups and after-hours messages**
- An operations employee: 120+ work groups, 30+ active every day (2026-10) — [工人日报](https://news.qq.com/rain/a/20261024A04NLL00)
- A judge quoted there: firms cannot treat constant availability as a duty or punish staff for not answering the group after work — same link
- An employee won 30,000 yuan in overtime pay for after-hours WeChat work (Beijing court, 2023) — [虎嗅](https://www.huxiu.com/article/4909213.html)

**收到 / 好的 / 好** [REPORT, 2023-12] — all from [界面](https://www.jiemian.com/article/10515163.html)
- Safe to a boss: "收到", "明白", "好的".
- One employee's ranking: 收到 = I know; 好的 = I will do it; 好 = I agree and will do it.
- The opinions conflict: another man's boss said "好" made him sound like the leader and told him to write 收到 or 明白.
- "OK" was called impolite to leaders. Avoid "呵呵", "噢", "嗯", which read as cold.
- Newcomers are told to watch first and follow the others: "跟随大部队不会出错".
- A man typed "收到" three times to one notice by mistake and failed probation for "工作态度太敷衍".

**辛苦了**
- One marketing employee was told it is what a superior says to a subordinate. In the same article other staff paste "辛苦了" under the boss's weekend posts, so practice is split — [界面](https://www.jiemian.com/article/10515163.html)

**麻烦 (the polite request)**
- Recommended bug message: "这个接口在 XX 场景返回 500，麻烦看下日志". Avoid judging people: "你这接口又挂了" (2026-10-17) — [掘金](https://juejin.cn/post/7697162867456327695)

**The 🙂 [微笑] face**
- Among young people it carries the meaning of "呵呵" (sarcasm). In a Shanghai firm an employee wrote "少在这里给我发死亡微笑" and was fired in July 2022. The court did not accept that the emoji must mean mockery — [澎湃, 2023-08](https://m.thepaper.cn/newsDetail_forward_24067404)
- A customer complained about a service worker's 🙂 after every reply: "让人觉得阴阳怪气" [OLD 2019] — [人民号](https://www.peopleapp.com/column/30036819165-500001868845)
- Older managers may still use it as a sincere smile [SNIPPET] — same 澎湃 article

**在吗**
- Advice pieces: go straight to the matter, do not send "在吗" or "看到请回复" [SNIPPET; page blocked] — [36氪](https://www.36kr.com/p/1724295348225)

**@所有人**
- Example: HR used @所有人 late at night to announce a stair-climbing rule. The argument in the group ended with a probationer's dismissal — [界面](https://www.jiemian.com/article/10515163.html)

**Leaving a trail**
- "职场遇到问题要往出抛……做好工作留痕" (raise problems openly, keep a written record; 2025-04) — [V2EX 1126155](https://www.v2ex.com/t/1126155)

**Saying no or disagreeing**
- Blunt forms developers use: "这个需求不合理", "这个需求没必要", "这个需求做不了" [OLD 2020] — [人人都是产品经理](https://www.woshipm.com/pd/4155694.html)
- Soft reply when caught unprepared: "这个问题我之前确实没考虑到，会后确认，今天几点前给结论。" (2026-08) — [人人都是产品经理](https://www.woshipm.com/zhichang/6447945.html)
- For personal matters, talk privately and not in the group: "私下搞好，不要声张。" (2025-10) — [V2EX 1169451](https://www.v2ex.com/t/1169451)

### Inferences
- Course-safe set **(composed)**: "收到，我今天下班前给你。" / "好的，我看一下。" / "麻烦帮我看一下这个问题，谢谢！" / "不好意思，刚才在开会。" / "今天可能来不及，明天上午可以吗？" / "我有一个小问题想确认一下。"
- Teach "谢谢" and "麻烦你了" upward; keep 辛苦了 for equals.
- Teach: first message = greeting + the request in one go, never 在吗 alone.

### Gaps
- No good source on voice messages (语音) in work chats, on 企业微信 internals, or on current read-receipt settings. Help pages of DingTalk and Feishu were not reached.

## Meetings

### Takeaway
A stand-up is meant to last about ten minutes with three points: yesterday, today, what help I need. Requirement reviews are where open disagreement is normal. Much jargon is mocked, but 对齐, 排期, 提测, 上线 and 复盘 are working words.

### Cited Findings

**Stand-up (站会)** [OLD 2019, but detailed]
- Content: "昨天做了什么（同步进度），今天计划做什么（同步计划），需要什么协助" — [V2EX 623908](https://www.v2ex.com/t/623908)
- Target length: "控制在 10 分钟以内，每个人不超过 1 分钟". Reality: one team planned 15 minutes and used 45 — same link
- 2025: a man with no tasks for four weeks invented updates until the group lead questioned them, then "不敢编了" — [V2EX 1111667](https://www.v2ex.com/t/1111667)

**Requirement review (需求评审), 2026-08** — [人人都是产品经理](https://www.woshipm.com/zhichang/6447945.html)
- Product: "这个需求业务很着急，必须尽快上线。"
- Developer: "这个逻辑根本走不通，做不了。" Developers' first reaction is often "为什么？"
- Tester: "异常情况怎么办？验收标准到底是什么？"
- Dangerous phrase from product: "这个功能很简单的".
- Good ending: state what is agreed, what is open, who owns it and by when.

**Hierarchy**
- An Alibaba newcomer was often sent to meetings just to listen and take notes. She felt "如听天书" and thought "开会都听不懂，我干什么活。" Her lesson: not knowing is fine, know whom to ask [OLD 2019] — [Alibaba Cloud community](https://developer.aliyun.com/article/703256)
- A marketing employee was scolded for arriving at 9:56 when the boss had come at 9:50 — [界面, 2023](https://www.jiemian.com/article/10515163.html)

**Jargon mocked as 黑话**
- 赋能, 链路, 抓手, 心智, 颗粒度, 拉齐/对齐. Example: "这个方案颗粒度不够细。" A newcomer took "拉齐水位" literally and colleagues laughed for a long time. One new hire concluded: "互联网公司不说人话。" [OLD 2021] — [《人物》](https://www.peopleapp.com/rmharticle/30020825352)
- A 2024 state-media column lists 对齐颗粒度, 底层逻辑, 闭环, 组合拳, 垂直, 矩阵, 拉通, 端到端. Its joking glosses: 闭环 = making your own story add up; 组合拳 = messing about together — [半月谈/中新网](https://www.chinanews.com.cn/gn/2024/02-05/10159178.shtml)

**Jargon seen in normal use in the sources**
- 联调 (joint front/back testing), 接口, mock: "接口好了没？" is called the most frequent line in such chat groups (2026-12) — [掘金](https://juejin.cn/post/7720810996855554075)
- +1 = direct manager, +2 = manager's manager — [V2EX 1212535](https://www.v2ex.com/t/1212535)
- "小版本周更、大版本月更" described as an industry default at AI product firms (2026-06) — [劳动报](https://stock.10jqka.com.cn/20260615/c677473128.shtml)

### Inferences
- Plain glosses for the course **(note author's knowledge, not sourced)**: 需求 task/requirement; 排期 to schedule, put a date on a task; 提测 hand over to testing; 上线 release; 回滚 roll back; 复盘 review after the event; 对齐 get on the same page; 拉通 coordinate several teams; 背锅 take the blame; 甩锅 pass the blame.
- Keep 对齐 and 复盘 as useful. Use 赋能, 抓手 and 颗粒度 only as a joke.
- Call phrases **(composed)**: "大家听得到吗？" / "听得到。" / "你的声音有点卡。" / "你静音了。" / "我共享一下屏幕。" / "看得到我的屏幕吗？" / "不好意思，我迟到了，我在地铁上，信号不好。" / "那我先说。昨天我……今天我……没有问题。"

### Gaps
- No first-hand source for the fixed phrases of an online call. Whether juniors speak up in 2025–2026 is not documented here.

## Code work: bugs, help, review, releases, incidents, deadlines

### Takeaway
Good practice is polite and factual: reproduce first, send the request ID and a screenshot, describe the effect, ask "麻烦看下日志". In a live failure, report and roll back first, find the cause second, hold the 复盘 third.

### Cited Findings

**Reporting a bug (2026-10)** — [掘金](https://juejin.cn/post/7697162867456327695)
1. Reproduce it yourself ("先自己复现一遍").
2. Check the request in the Network panel and decide whether it is front or back end.
3. Create a ticket: title, environment, page, account, steps, expected result, actual result, request ID, screenshot.
4. Tell the colleague factually and give the effect, e.g. "这个 bug 影响所有用户登录".
5. Do not just wait ("不要干等"). Test again after the fix.

**Waiting for each other**
- "接口好了没？", "后端没好怎么先把页面写完？" (2026-12) — [掘金](https://juejin.cn/post/7720810996855554075)

**Code access and review** [REPORT, 2024-09] — [V2EX 1069371](https://www.v2ex.com/t/1069371)
- Access is requested when needed. Code outside your area: "能读不能写".
- "提代码就走 merge request"; non-compliant requests are sent back ("打回来"); code enters the repository only after review.

**Incident, step by step**
1. Tell the direct lead at once; the lead informs those affected: problem, scope, plan, expected recovery — [Pragmatic Java Engineer](https://rowkey-books.gitbook.io/pragmatic-java-engineer/online-debug)
2. Check what changed recently, above all a new release. Alibaba Cloud's guide looks at releases and config changes within 2 hours, stops ongoing ones and rolls back [SNIPPET, 2023] — [Alibaba Cloud](https://developer.aliyun.com/article/1232065)
3. Roles: people who restore (two or more), people who investigate, people who keep others informed [SNIPPET] — same link
4. Keep the evidence, read logs, check disk, network, cache and outside systems — [Pragmatic Java Engineer](https://rowkey-books.gitbook.io/pragmatic-java-engineer/online-debug)
5. Review (复盘): for P0/P1 failures within one working day; the person involved and their lead must attend; minutes go out by mail [OLD 2021] — [人人都是产品经理](https://www.woshipm.com/zhichang/4436080.html). Another guide says within two days [OLD 2021] — [Tencent Cloud](https://cloud.tencent.com/developer/article/1851327)

**Blame**
- Official tone: discuss the problem, not the person — [Tencent Cloud](https://cloud.tencent.com/developer/article/1851327)
- Real fear: "背着Bug后绩效C、D没跑了" (a bug on your name means a bad rating) — [人人都是产品经理](https://www.woshipm.com/zhichang/4436080.html)
- Front-end developers complain they are contacted first. A calm reply: "直接找前端正常，毕竟面向用户"; being called first "不代表认为是你的问题" [OLD 2019] — [V2EX 594481](https://www.v2ex.com/t/594481)

**AI at work (Dec 2026)**
- Programmers joke about the old days as "古法编程" and call themselves "AI 驾驶员". When something breaks: "我问问 AI。" — [V2EX 1265343](https://www.v2ex.com/t/1265343)

**English inside Chinese, as it appears in the sources**
- bug, merge request, mock, review, coding, leader, OKR, KPI, offer, push, if, CEO, demo, Token, Request ID: see the V2EX and 掘金 links above.

### Inferences
- Scene "payment broke" **(composed)**: "支付出问题了！用户付不了钱。" / "是不是你的接口有问题？" / "不是我，我没改接口，你看看前端。" / "先别吵，我们先回滚吧。" / "好，我来回滚。" / "现在好了。我们一起看一下日志。" / "找到了，参数写错了。" / "没事，明天复盘。"
- Moving a deadline **(composed)**: "这个功能今天可能做不完，我需要多一天，可以吗？" / "明天能提测吗？" / "我估计要三天。"
- Asking for help **(composed)**: "你现在方便吗？我这边有一个 bug，想请你帮我看一下。"

### Gaps
- No first-hand 2025–2026 story of a release night or on-call duty (值班) was found.

## Daily rhythm, pay, joining and leaving

### Takeaway
Hangzhou hours range from 9–17:00 to 10:30–21:30. 996 is illegal on paper and less often stated openly, yet extreme overtime inside Alibaba's own DingTalk became a national scandal in June 2026. A lunch nap with lights off is normal.

### Cited Findings

**Hours**
- Nine Hangzhou replies on one day (2025-07-23): five start at 9:00 and leave between 17:00 and 18:00, one leaves 18:30, one 20:00 ("开会可能早 9 晚 10"), one 21:00, one works 10:30–21:30. Three mention two-day weekends (双休) — [V2EX 1147024](https://www.v2ex.com/t/1147024)
- Saturday work and alternating six-day weeks (大小周) still exist: "我们加班没调休也没加班费" (2026-03) — [V2EX 1197907](https://www.v2ex.com/t/1197907)
- [RULE] China's top court declared 996 illegal on 2021-08-27; ByteDance shortened hours in Nov 2021; enforcement is doubted — [Wikipedia 996](https://en.wikipedia.org/wiki/996_working_hour_system)
- Hangzhou firms on a volunteer "955" list: ArcSoft, Cisco, MicroStrategy, Nokia, RingCentral, State Street, Zoom (undated, approximate) — [955.WLB](https://github.com/formulahendry/955.WLB)

**The DingTalk affair (2026)**
- Two former employees published essays. The product manager reported about 15 hours a day in one project and 1.5 days off a month — [劳动报, 2026-06-15](https://stock.10jqka.com.cn/20260615/c677473128.shtml)
- The former vice-president: "每天9點上班，凌晨2點回家，只睡5個小時" — [UDN, 2026-06-10](https://udn.com/news/story/7332/9558274)
- Staff watched the lights of the rival Feishu office and were expected to stay later ("望舒行动") — [界面](https://www.jiemian.com/article/14550713.html)
- On 2026-06-10 Alibaba's partner committee wrote that this is "不是阿里文化该有的样子"; on 06-11 the DingTalk CEO (花名 无招) stepped down — [同花顺](https://stock.10jqka.com.cn/20260611/c677393644.shtml)
- The essays are the authors' own accounts and were not confirmed by the company.

**Lunch and nap**
- Alibaba Cloud: "有午休，12:00-13:30，我们部门还会熄灯。" Another says only until 13:00 (2025-04) — [V2EX 1127295](https://www.v2ex.com/t/1127295)
- DingTalk: the break ends about 13:30, after which the CEO walked between the desks — [界面](https://www.jiemian.com/article/14550713.html)
- "Should I wake my colleague?" One joke answer: say the boss is coming, "领导来了" (2025-10) — [V2EX 1167589](https://www.v2ex.com/t/1167589)

**Nicknames (花名)** — [投资界, 2024-02](https://news.pedaily.cn/202402/530261.shtml) unless marked
- Alibaba: required on joining, two characters, no repeats, names of former staff stay reserved.
- NetEase: "昵称" encouraged since Sept 2020; words like 总, 哥, 姐 discouraged.
- Tencent: English names. In practice people still add 姐, 哥 or 总 after the name.
- An Alibaba employee's manager told her to choose carefully, as the name stays with you for life [OLD 2019] — [Alibaba Cloud community](https://developer.aliyun.com/article/703256)

**Team building (团建)**
- Weekend 团建 clashed with a paid trip and the boss said no leave. Advice: write privately and send the bookings ("机酒记录私信老板") (2025-10) — [V2EX 1169451](https://www.v2ex.com/t/1169451)

**Year-end bonus (年终奖)**
- Replies in early 2026 ran from "这次真是 0 了" to "发四个月" and "正常 18 薪打满" — [V2EX 1187382](https://www.v2ex.com/t/1187382)
- Alibaba (2026-05): the 13th salary is merged into the year-end bonus and renamed; payment moves from the Spring Festival month to April–May — [Sina](https://finance.sina.cn/2026-05-27/detail-inhzieiu0909473.d.html)

**Interviews (Dec 2026)**
- "大厂还是需要手撕算法的" (big firms still ask for hand-written algorithms). For Alibaba outsourcing: "打开钉钉，远程写代码" — [V2EX 1265471](https://www.v2ex.com/t/1265471)

**Probation and resignation** [RULE] — [劳动合同法 Arts. 19, 20, 37, 40, 47](https://zh.wikisource.org/wiki/中华人民共和国劳动合同法)
- Probation: at most 1 month for a contract under 1 year, 2 months for 1–3 years, 6 months for 3 years or more. Pay at least 80%.
- Resigning: 30 days' written notice, 3 days during probation.
- No-fault dismissal: 30 days' notice or one extra month's pay, plus one month's pay per year worked. This is the "N+1" everyone mentions.

**Layoffs**
- Dec 2026: "昨天上午部门解散"; the writer got "n+1" for 6 years, paid with the salary — [V2EX 1265664](https://www.v2ex.com/t/1265664)
- Dec 2026: another got nothing ("一分钱没给"), was told to go to arbitration and to look for work after the New Year — [V2EX 1265698](https://www.v2ex.com/t/1265698)
- Common advice: "别签字" (do not sign at once) (2025-12) — [V2EX 1180793](https://www.v2ex.com/t/1180793)

### Inferences
- A believable Hangzhou day: arrive 9:00–10:00, stand-up, lunch at 12:00, nap with lights off until 13:30, leave 18:00–20:00, later at a big firm or before a release.
- A foreign heroine at Alibaba would get a two-character 花名. That makes a good first-week scene.

### Gaps
- No source on team lunches, on what is taboo in salary talk, or on 2025–2026 hours at NetEase specifically. No statistics; forum samples only.

## Leave: sick, annual, approval, swapped days, Spring Festival

### Takeaway
The habit is a short private message to the lead plus a request in the app. Statutory annual leave is only 5 days for most people under 10 working years, so people attach it to public holidays and negotiate.

### Cited Findings

**Sick leave**
- Law commentary (2026-12): with valid medical proof the employer checks only the form; a WeChat request followed by papers is usually acceptable. If nobody answers, write again the next day and keep the records — [中工网](https://m.gmw.cn/2026-12/09/content_1304593469.htm)
- Half day or full day? "不舒服肯定是一整天"; "我们甚至可以按小时请"; "说一下就可以了，不用特别请" [OLD 2023] — [V2EX 986154](https://www.v2ex.com/t/986154)
- In winter 2025 colleagues and the boss feared infection, and the writer regretted coming in — [V2EX 1173418](https://www.v2ex.com/t/1173418)

**Annual leave (年假)** [RULE] — [条例 Arts. 3, 5](https://zh.wikisource.org/wiki/职工带薪年休假条例)
- 5 days after 1 year of total work, 10 days after 10 years, 15 days after 20 years. Unused days that the employer could not arrange are paid at 300%.

**How people word the request (2025-01)** — [V2EX 1106689](https://www.v2ex.com/t/1106689)
- "回家过年", "家里有事", "抢不到车票了", or only "请年假".
- Too much honesty can hurt: "错峰出去玩" was criticised; one person was told "用词要委婉一点".
- Another manager: "请假就直接说请假就行了，不用说理由". App notice: "审批已通过".

**Cost of leave in a harsh team**
- The DingTalk product manager took 1.5 days around Qingming and got a B- rating, "因为请假" (2026) — [界面](https://www.jiemian.com/article/14550713.html)

**Skipping the procedure is risky**
- An employee only answered HR "休年假", did not ask his supervisor, and ignored calls and a return notice. His dismissal was ruled lawful (case of 2021) — [中工网](https://m.gmw.cn/2026-12/09/content_1304593469.htm)

**Public holidays 2027** [RULE, issued 2026-11] — [国务院办公厅](https://www.gov.cn/zhengce/content/202611/content_7085101.htm)
- Spring Festival: 5–13 Feb, 9 days; working days Sun 31 Jan and Sun 14 Feb.
- Labour Day: 1–5 May; working day Sat 8 May.
- National Day: 1–7 Oct; working days Sun 26 Sept and Sat 9 Oct.
- New Year, Qingming, Dragon Boat and Mid-Autumn have no swapped days. The notice encourages joining annual leave to holidays.

**Two meanings of 调休**
- (a) Official swapped workdays around a holiday: "放假调休" — [国务院办公厅](https://www.gov.cn/zhengce/content/202611/content_7085101.htm)
- (b) Time off in return for overtime: "加班没调休也没加班费" — [V2EX 1197907](https://www.v2ex.com/t/1197907)

**Spring Festival 2026 at companies**
- Most firms followed the statutory 15–23 February, some added 1–3 days; holiday duty was often voluntary: "不想值班直接说就行" — [V2EX 1187485](https://v2ex.com/t/1187485)

### Inferences
- Sick-day chat **(composed)**: "王哥，早上好。我今天不舒服，发烧了，想请一天病假。那个任务我明天做完，可以吗？" / "好的，好好休息，不着急。记得在钉钉上提交一下。" / "已经提交了，谢谢！" / "已通过。多喝热水。"
- Holiday chat **(composed)**: "我想在国庆前请两天年假，可以吗？" / "那周我们要上线，你能等上线以后再走吗？" / "可以。那我上线第二天走，行吗？" / "行，你先提审批。"
- The holiday scene has natural stakes: with 5 statutory days, two days off is 40% of a year's leave.

### Gaps
- Sick-pay rates in Zhejiang and employer handbooks at Alibaba or NetEase were not checked.

## A foreigner's angle

### Takeaway
Expect Chinese in meetings and documents. English may be enough in code and in international units such as Lazada. Legal stay depends on the employer. First-person evidence is thin and mostly 2019–2020.

### Cited Findings

**Language**
- American developer, about HSK5–6: "Basically all my technical discussions are in Chinese." [OLD 2019] — [Hacker News](https://news.ycombinator.com/item?id=19500740)
- Counter-example, Java engineer at Lazada/Alibaba Group who had worked at Alibaba Cloud: "I don't speak Chinese well, but for my role as an engineer, that's not a huge problem." [OLD 2020] — [Le Wagon](https://blog.lewagon.com/news/life-in-chinese-tech-giant/)
- Same event, a strategist at Tencent Games: without fluent Chinese "you're going to run into a language barrier", and foreigners must work harder on relationships — same link
- A 2026 anonymous review by a Hangzhou engineer at Alibaba: good pay, long hours, internal tools in half Chinese, half English [SNIPPET] — [Indeed](https://sg.indeed.com/cmp/Alibaba)
- Alibaba once gave overseas hires in Hangzhou a special programme with compulsory Chinese lessons [OLD ~2017, SNIPPET] — [Quartz](https://qz.com/work/1161361/what-alibaba-wants-its-foreign-employees-to-understand-about-china)

**How colleagues treat foreigners** [OLD 2019] — [Hacker News](https://news.ycombinator.com/item?id=19500740)
- People did not expect a white American to speak or read any Mandarin.
- Personal remarks come easily: "wow, you've gotten fatter, what did you eat?"
- People are kind once you know them; trust takes longer without a shared background.

**Work permit** [RULE; city pages differ in detail]
- Only the employer can apply. A new job needs a new permit, and the old one must be cancelled first. Early end of contract: the employer applies for cancellation within 10 working days. If you hold a valid work residence permit and keep the same profession, the change can be made inside China — [Shenzhen government](https://www.sz.gov.cn/en_szgov/services/personal/employment/content/post_13069835.html)
- Category B (professional): bachelor's degree, two years' experience, under 60 — same link
- After cancellation you may apply for a stay visa of up to 30 days to find a new employer or leave (Hainan University, 2025-09) — [Hainan University](https://global.hainanu.edu.cn/info/1047/14475.htm)

**Social insurance** [RULE]
- Foreign employees must join all five kinds (pension, medical, work injury, unemployment, maternity); the employer registers within 30 days. Agreements with 12 countries are in force and exempt only some contributions: Germany, South Korea, Denmark, Finland, Canada, Switzerland, Netherlands, Spain, Luxembourg, Japan, Serbia, Kyrgyzstan. On leaving, the personal account balance can be paid out — [Shanghai government, 2026-08-28](https://english.shanghai.gov.cn/en-FAQS-WorkinShanghai/20260828/dd1042c8b283404d84c74ea6012d63e0.html)

### Inferences
- Russia and most CIS countries are not on that list, so their citizens would normally pay full contributions (Kyrgyzstan is on it).
- Helpful beginner lines **(composed)**: "不好意思，我中文不太好，你可以说慢一点吗？" / "这个词是什么意思？" / "你可以发文字给我吗？我想翻译一下。" / "我先确认一下，我的理解对不对？"
- Asking for text instead of speech is realistic, because chat apps and meeting transcripts can be translated.

### Gaps
- No 2025–2026 first-person account by a foreign developer in Hangzhou was found. Reddit r/chinalife, 知乎, 脉脉, 牛客 and Xiaohongshu were not reached before the search quota ended.
- No Hangzhou or Zhejiang page on permits or social insurance was opened; the rules above come from Shenzhen, Shanghai and Hainan pages.
- The 2025 Vocal article about a Briton doing 996 in Guangzhou was read and left out as unreliable (no named author, no sources).
