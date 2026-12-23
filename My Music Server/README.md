# Pine Player MyPlayer 만들기

> 이 문서는 `tools/make_myplayer_readme.py` 가 앱의 원본(`DGWebPlayerBridge.h` · `pine.js`)에서 만든다. 손으로 고치지 말 것.
> 이 앱의 브리지 판: **2**. 편집기 자동 완성은 같은 폴더의 `pine.d.ts`.

MyPlayer는 웹 플레이어 창을 그리는 폴더 하나다 — HTML · CSS · (원하면) 자바스크립트. 앱은 그 폴더를 `myplayer://<id>/` 로 읽어
창 안의 웹뷰에 띄우고, MyPlayer는 `Pine` 객체로만 앱과 말한다.

## 1. 폴더

```text
My Player/
  manifest.json      이름 · id · 판 · 창 크기 · 권한 · 설정
  index.html         시작 페이지(manifest 의 entry)
  myplayer.css       모양
  theme.css          색 · 글꼴(--pine-* 토큰만 바꾸는 곳)
  README.md          이 문서
  pine.d.ts          형 정의(편집기 자동 완성)
```

사용자 MyPlayer 폴더는 `~/Music/PinePlayerPro/MyPlayer/`. 창 메뉴 › **마이 플레이어**(My Player) 에 이 폴더의 하위 폴더 이름이 펼쳐지고, 고르면 그 MyPlayer로
창이 열린다(읽지 못한 폴더는 흐리게 — 까닭은 도움말). 같은 메뉴의 **Standard로 새 MyPlayer 만들기** 가 Standard를
이 폴더에 복사하고(id · 이름만 바꿔) Finder 로 연다. MyPlayer 폴더 밖의 파일은 읽을 수 없다(`..` · 링크 모두 막힌다).

## 2. manifest.json

| 키 | 뜻 |
|---|---|
| `id` | 소문자 · 숫자 · 점(`com.example.neon`). 같은 id 면 같은 MyPlayer — 꾸러미를 다시 열면 업데이트 |
| `name` · `version` · `author` | 메뉴 · 설치 시트에 보인다. `version` 은 숫자로 견준다(`1.10.0` > `1.9.2`) |
| `api` | 필요한 브리지 판(이 앱은 2). 더 크면 열지 않는다 |
| `entry` | 시작 페이지(기본 `index.html`) |
| `base` | `"default"` 면 이 폴더에 없는 파일은 Standard 것을 쓴다 — `theme.css` 하나만 둔 MyPlayer도 된다 |
| `window` | `width` · `height` · `minWidth` · `minHeight` · `resizable` · `titlebar`(`standard` · `transparent` · `hidden`) |
| `permissions` | 아래 6장 |
| `network` | 접속할 주소(`https://host[:port]`). 사용자가 허락한 곳만 열린다 |
| `settings` | 앱이 그려 주는 설정 시트 — `key` · `type`(color · bool · choice · number · text) · `label` · `default` · `options` · `min` · `max` · `step` · `unit` · `cssVar` |
| `localizations` | `{"ko": {"name": "…", "settings": {"key": "이름표"}}}` |

설정에 `cssVar` 를 적으면 SDK 가 값을 그 CSS 변수에 바로 건다 — 스크립트 없이 색 · 크기를 바꾸게 할 수 있다.
값은 `Pine.settings`, 바뀌면 `settings` 이벤트.

## 3. 세 가지 깊이

1. **테마** — `base: "default"` 에 `theme.css` 만: `:root { --pine-accent: #e0457b; }`
2. **부품** — HTML 에 `<pine-transport>` · `<pine-tracklist>` 같은 부품을 놓고 CSS 로 꾸민다(스크립트 없음).
3. **스크립트** — `Pine.call` · `Pine.on` 으로 화면을 마음대로.

```html
<link rel="stylesheet" href="pine://sdk/pine.css">
<script src="pine://sdk/pine.js"></script>
```

## 4. SDK

```text
Pine — 앱과의 약속은 DGWebPlayerBridge.h 가 기준.
  Pine.call(cmd, args) → Promise    명령(권한이 없으면 "permission denied" 로 거절)
  Pine.send(cmd, args)               보내기만
  Pine.on(event, fn) → 끊는 함수      앱 이벤트(playback · track · time · artwork · list · playlists · reveal · settings ·
                                     queue · appearance · eq · output · lyrics · lyricsLine · library · folders)
                                     + SDK 이벤트 items(보는 목록의 곡을 다시 읽었다 — { items, name, newList })
  Pine.playWithin(index, within) · Pine.inSearchResults() · Pine.leaveSearchResults()
                                     검색으로 거른 곡들만 "검색 결과"로 틀기 · 검색을 바꾸면 보던 목록으로 돌아가기
  Pine.subscribe(event, fn, hz, opts) → 끊는 함수
                                     신청해야 오는 이벤트(levels · spectrum, time 을 더 자주). 마지막 fn 을 끊으면 신청도 거둔다.
                                     spectrum 에 { detail: "fine" } 이면 고해상도(fine: 1/6 옥타브 59 대역)도 온다.
  Pine.last[event]                   받은 마지막 값
  Pine.ready → Promise               연결이 끝나면 hello 의 답(연결 못 하면 null)
  Pine.hasFeature(name) → bool       hello 의 features 에 있나(연결 전엔 false)
  Pine.settings · Pine.myplayer · Pine.permissions
  Pine.items                         보는 목록의 곡(목록 순서) — 부품들이 같이 쓴다
  Pine.formatTime(초)
  Pine.language · Pine.t(text, values) · Pine.translate(root)
                                     말(features "i18n") — 앱이 쓰는 언어와 번역. 열쇠는 영어 글 그대로, 번역은 manifest
                                     localizations.<언어>.strings. HTML 은 data-pine-i18n 요소의 글과 title · placeholder ·
                                     aria-label · alt 를 SDK 가 알아서 옮긴다(스크립트가 만든 글은 Pine.t 로)

부품(HTML 만으로 쓴다 — MyPlayer 2단계). shadow DOM 없이 그리므로 class(.pine-*)로 마음대로 꾸민다.
  <pine-now-playing fields="title subtitle format">   <pine-artwork>
  <pine-transport buttons="shuffle prev play next repeat">
  <pine-seek>  <pine-time show="position|duration|remaining">  <pine-volume>
  <pine-playlists art="on" art-size="64">  <pine-list-info>  <pine-search>
    pine-playlists 는 artwork 권한이면 목록마다 대표 그림(img.pine-playlist-art — 그림이 없으면 li.no-art)을 이름 앞에.
    art="off" 면 이름만
  <pine-library groups="smart artists albums genres" collapsed="artists albums genres">
                                                  라이브러리 — 스마트 목록 · 가수(펼치면 앨범) · 장르, 누르면 그 곡들을 연다.
                                                  묶음 제목을 누르면 접고 편다(collapsed 는 처음에 접어 둘 묶음)
  <pine-folders>                                  폴더 — 등록 폴더 · 홈 · 볼륨(펼치면 하위 폴더), 누르면 그 폴더의 곡을 연다
                                                  (library.paths 권한. 없으면 비어 있다)
  <pine-tracklist columns="index title artist album time type">
  <pine-levels hz="30">  <pine-spectrum hz="30">  <pine-lyrics>        (audio · lyrics 권한)
  <pine-spectrum detail="fine">  → 59 대역을 이은 곡선(canvas, 색은 CSS color). draw="bars" 면 막대
  메타 정보 새로 읽기 진행(metaRefresh)은 SDK 가 창 오른쪽 아래에 보인다 — 아래 재생 막대엔 data-pine-bottom-bar,
  직접 그리려면 <html data-pine-meta-progress="off">
  <pine-tracklist> 의 줄을 오른쪽 버튼으로 누르면 앱의 곡 메뉴(showItemMenu — 재생 · 메타 정보 편집 · Finder · 메타 정보 업데이트)
  <pine-spectrum channel="left|right">  → 한 채널만(fine 의 left · right, detail="fine" 이 따라온다). 없으면 L · R 평균
    pine-lyrics 는 앱이 보내는 lyricsLine 으로 지금 줄을 고른다(.current, 화면 가운데로). 지금 줄에는
    --pine-line-duration(그 줄의 길이, 초)을 걸어 둔다 — CSS 애니메이션으로 줄 안 진행을 칠할 수 있다.
    scroll="off" 면 따라 굴리지 않는다
  <pine-caption next="on" karaoke="on">           가사 자막 — 지금 줄(노래방처럼 칠한다)과 다음 줄(흐리게). 앱의 lyricsLine 을
                                                  따른다(lyrics 권한). 시간 있는 가사가 없으면 .pine-caption-none(내용이 빈다).
                                                  칠하기는 CSS 애니메이션(--pine-caption-length · --pine-caption-delay), 일시정지면 멈춘다

파일 드롭 — 파인더에서 끌어 온 파일 · 폴더를 data-pine-drop 요소에 놓는다(앱이 받는다, 경로는 웹에 오지 않는다).
  data-pine-drop="playlists"  이름을 물어 새 재생목록을 만들어 넣는다      <pine-playlists> 의 기본
  data-pine-drop="items"      보는 목록 끝에 넣는다(저장한 재생목록일 때만)  <pine-tracklist> 의 기본
  data-pine-drop="off"        끈다. 겹치면 안쪽 요소가 이긴다. 놓을 자리 위에 있는 동안 .pine-drop-over 가 붙는다

창 끌기 — manifest window.titlebar 가 "transparent" · "hidden" 이면 data-pine-drag 를 단 요소 위에서 창을 끈다
(그 안의 단추 · 입력 · data-pine-drag="off" 는 빼고). 하나도 없으면 맨 위 28px. 제목 막대 높이는 --pine-titlebar-height.

키: 스페이스 재생/일시정지(글을 쓰는 중이 아니면) · ⌘F 검색 · 곡 표에서 ↑↓ · Enter.
<body data-pine-keys="off"> 면 SDK 가 키를 받지 않는다.

번호(index)는 늘 보는 목록의 인덱스다 — 화면에서 정렬 · 검색해도 그 값으로 명령한다.
```

## 5. 브리지 약속

`Pine.call(cmd, args)` 의 명령과 `Pine.on(event, fn)` 의 이벤트. 이 앱의 원본 그대로다.

```text
 ── 웹 → 앱 (명령) ────────────────────────────────────────────────────────────────────────────────────
   window.webkit.messageHandlers.pine.postMessage({ id, cmd, args })
     id   : 숫자. 있으면 답을 돌려준다(Pine._resolve / Pine._reject). 없으면 보내기만.
     cmd  : 아래 명령 이름.
     args : 객체(없으면 {}).
   자바스크립트에서는 Pine.call(cmd, args) → Promise, Pine.send(cmd, args) 로 쓴다.

   hello                       → { version, app, features, language, myplayer: {id, name, version}, permissions }
                                                                        연결 확인. 그 뒤로 이벤트를 보낸다. language: 앱이 쓰는
                                                                        언어(features "i18n") — 페이지는 읽히기 전부터
                                                                        window.__pineI18n { language, strings } 로도 안다
                                                                        (strings: manifest localizations.<언어>.strings,
                                                                        SDK 의 Pine.t · data-pine-i18n 이 쓴다)
   getState                    → { playback, track, list }              아래 이벤트 payload 와 같은 꼴
   getPlaylists                → { names: [string], current: string|null, playlists: [{ name, art? }] }
                                                                        art: artwork 권한이면 목록의 대표 그림(pine://artwork/item/…,
                                                                        ?size= 를 붙인다, 없으면 404) — 그림이 있는 첫 곡. 목록을
                                                                        고치면 주소가 바뀐다
   getItems                    → [ { index, title, artist, album, time, type, path } ]   보는 목록(목록 순서)
   getArtwork                  → string|null                            지금 곡 그림(data:image/jpeg URL)
   openPlaylist  { name }      → bool                                   저장한 재생목록을 보는 목록으로
   playIndex     { index }     → bool                                   보는 목록의 index 줄을 재생(목록 인덱스)
   playIndex     { index, within: [index…] } → bool                     검색으로 거른 줄들(보는 목록 인덱스, 보이는 순서)만
                                                                        "검색 결과" 목록으로 열고 그 안에서 튼다 — 다음 곡 ·
                                                                        셔플 · upNext 가 찾은 곡들 안에서. library 권한.
                                                                        뒤이어 list 이벤트(새 목록)가 온다. 다 들어 있으면 그대로
   togglePlay · next · prev    → true                                   재생/일시정지 · 다음 · 이전(연타는 쌓인다)
   seek          { position }  → true                                   초
   setVolume     { value }     → number                                 0…1 → 실제로 걸린 값
   toggleMute · toggleShuffle · cycleRepeat → true
 ── v2 (S4) ──
   getItems { offset, limit }  → [Item]                                 쪽 나눠 읽기. Item 에 id(바뀌지 않는 곡 id),
                                                                        artwork 권한이면 art("pine://artwork/item/<id>" —
                                                                        곡의 앨범아트, ?size=64…640, 없으면 404)
   getItem { id } → Item · search { text, limit } → [Item]
   getSubtracks { index }      → [ { track, title, artist, time } ]     CUE 시트 · SACD ISO 안의 곡들(features "subtracks").
                                                                        그런 줄의 Item 에는 subtracks: true. track 은 1부터,
                                                                        time 은 모르면 0. 읽지 못하면 []
   playIndex { index, track }  → bool                                   그 줄(CUE · ISO) 안의 track 번째 곡부터 튼다
   getQueue → { attached, source, index, reserved, count, shuffle, upNext, items? }
                                                                        재생 큐(보는 목록에서 떨어져 있으면 items, D1).
                                                                        upNext: 다음에 나올 곡들의 큐 인덱스(100개까지) — 예약 →
                                                                        한 곡 반복 → 셔플 → 순서대로. 셔플은 앱이 한 바퀴의 순서를
                                                                        미리 섞어 정해 두므로 이 순서 그대로 나온다(셔플 · 반복을
                                                                        바꾸거나 곡이 넘어가면 queue 이벤트로 다시)
   reserve { index } → 예약 줄(-1 이면 풂)
   stop · seekBy { seconds } · setRepeat { mode } · setShuffle { on }
   getEQ → { mode: "bitPerfect"|"equalizer"|"hqFilter", presets, current } · setEQPreset { name }   audio
   getOutput → { device, sampleRate, sourceRate, bits, format }         audio
   getLyrics → { synced, rev, lines: [{ time, text, words? }] }        lyrics — 태그의 LRC → 곡 옆 .lrc → 태그의 글
                                                                        (시간 없으면 time -1). 디코더가 lyrics 자리에 채운
                                                                        태그 목록("KEY : 값")은 가사로 보지 않는다. 줄은 시각 순,
                                                                        [offset:] 은 이미 걸려 있다. words: 확장 LRC 의 낱말 시각
                                                                        [{ time, text }]. rev: 가사가 바뀔 때마다 오른다
   getLyricsLine → { rev, index, time, end, text, position }          지금 불러야 할 줄(features "lyricsSync") — 아래 lyricsLine
   subscribe { event, hz, detail? } · unsubscribe { event }  → 걸린 hz             잦은 이벤트(time ≤30 · levels · spectrum ≤60 Hz)는
                                                                        신청해야 온다. levels · spectrum 은 audio 권한
   window.setSize { width, height } · window.minimize · window.close · window.setAlwaysOnTop { on }
   window.setDragRegions { rects, exclude } → 끌 자리 수                 제목 막대를 숨긴 MyPlayer의 창 끌 자리(CSS px, 각 64개까지)
                                                                        SDK 가 data-pine-drag 요소로 알아서 보낸다
   window.setDropZones { zones: [{ kind, x, y, width, height }] } → 자리 수   파인더 파일을 놓을 자리(CSS px, 64개까지, 겹치면
                                                                        뒤의 것이 이긴다 — 문서 순서로 보내면 안쪽 요소). features
                                                                        "fileDrop". kind: playlists — 이름을 물어 새 재생목록을 만들고
                                                                        그 곡들을 넣는다(첫 항목이 폴더면 그 이름이 기본) · items — 보는
                                                                        목록 끝에 넣는다(저장한 재생목록일 때만 — 라이브러리 · 폴더 ·
                                                                        검색 결과 · Apple Music · 잠긴 목록이면 받지 않는다). 폴더는 안의
                                                                        곡까지. 파일 경로는 웹에 오지 않는다. 권한 없이(놓는 것은
                                                                        사용자다). SDK 가 data-pine-drop 요소로 알아서 보낸다
   showItemMenu { index }      → true                                   보는 목록 그 줄의 오른쪽 버튼 메뉴를 앱이 마우스 자리에 띄우고
                                                                        고른 것을 앱이 한다(features "itemMenu"): 재생 · 메타 정보 편집 ·
                                                                        Finder 에서 보기 · 메타 정보 업데이트(보는 목록 전체). 경로는
                                                                        웹에 오지 않는다. SDK <pine-tracklist> 는 알아서 부른다
   refreshMetadata             → true                                   보는 목록 곡들의 메타 정보를 파일에서 다시 읽는다(features
                                                                        "itemMenu" — 파일 창의 "재생목록 새로 고침"과 같다). 도는 동안
                                                                        3초마다 · 끝나면 list(→ SDK items)가 다시 온다. 진행은 이벤트
                                                                        metaRefresh { running, percent }. 이미 읽는 중이면 "busy"
   app.openPreferences · app.openEqualizer · app.switchWindow { to: "player"|"files" } · myplayer.log { level, message }
   myplayer.getSettings            → { values: {key: value}, schema: [...] }  MyPlayer 설정(manifest settings) — 권한 없이
   myplayer.setSetting { key, value } → { values, schema }                 값을 바꾼다(검사 — 틀리면 "invalid setting"),
                                                                        null 이면 기본값으로. 바뀌면 settings 이벤트
 ── 라이브러리 · 폴더 (features 의 "library" · "folders") ──
   재생목록 데이터베이스의 모든 곡(라이브러리)과 디스크의 폴더를 파일 창처럼 둘러본다. 노드를 열면 그 곡들이 보는 목록이
   된다(저장하지 않는 목록 — getItems · playIndex 가 그대로 쓰인다). 노드 id 는 불투명한 글이다 — 받은 그대로 돌려준다.
   library.getSmartLists       → [{ id, name, key }]                    스마트 목록 9개. key: all · newest · random ·
                                                                        recentlyPlayed · everPlayed · mostPlayed · neverPlayed ·
                                                                        favourites · leastFavourites(그림 고르기용)
   library.getArtists          → [{ id, name, albums, tracks }]         가수(앨범 가수가 있으면 그것), 이름 순
   library.getAlbums { artist } → [{ id, name, artist, tracks, art? }]  그 가수(artist 는 가수 id)의 앨범. artwork 권한이면 art
   library.getAlbums           → [{ id, name, artist, artistName, tracks, art? }]  모든 앨범(앨범 이름 · 가수 순).
                                                                        같은 이름이라도 가수(앨범 가수)가 다르면 따로
                                                                        (pine://artwork/item/<앨범 id> — 앨범의 한 곡 그림)
   library.getGenres           → [{ id, name, tracks }]
   library.open { id }         → { id, name, count }                    노드를 보는 목록으로(없는 id 면 "no such node").
                                                                        무작위 50 · 최근 추가 200 · 최근 재생 · 많이 들은 곡 100 까지
   library.setRating { index, rating } → rating                        보는 목록 index 줄의 별점 0…5(0 은 지움)
   folders.getRoots            → [{ id, name, path, kind }]             kind: registered(파일 창에 등록한 폴더) · home · volume
   folders.getChildren { id }  → [{ id, name, path }]                   하위 폴더, 이름 순. 읽을 수 없으면 "no access"
   folders.open { id }         → { id, name, count }                    폴더 바로 안의 재생할 수 있는 파일을 보는 목록으로
   folders.requestAccess { id } → bool                                  읽을 수 없는 폴더 — 사용자에게 열기 창으로 묻는다
                                                                        폴더 id 는 "folder:<경로>"(list 의 source 와 같은 꼴).
                                                                        뿌리 아래만 받는다("no such folder")

 ── 앱 → 웹 (이벤트) ──────────────────────────────────────────────────────────────────────────────────
   Pine._emit(name, payload) — Pine.on(name, fn) 으로 받는다.
   playback  { state: "playing"|"paused"|"stopped", shuffle, repeat, volume, muted }
             repeat: 0 없음 · 1 한 곡 · 2 전체 · 3 목록 1회 — 엔진의 REPEAT_MODE 와 번호가 다르다(브리지가 바꿔 준다)
   track     { title, artist, album, format, index, path, subtrack }   index: 보는 목록 안의 재생 줄(-1 이면 없음)
                                                                        subtrack: 그 줄이 CUE · ISO 면 울리는 곡(1부터), 아니면 0
   time      { position, duration }                                     초, 최대 초당 4번
   artwork   { url: string|null }
   list      { name, apple, count, rev, kind, source }                  보는 목록이 바뀌었다(곡은 getItems 로 다시 읽는다).
                                                                        kind: playlist · apple · library · folder · other(검색 결과 등),
                                                                        source: 연 노드 · 폴더의 id(아니면 null — 폴더는
                                                                        library.paths 권한이 있어야). 고른 노드 표시에 쓴다
   playlists { names, current, playlists }                              저장한 재생목록 이름이 바뀌었다(목록을 고쳐 대표 그림이
                                                                        바뀌었을 때도)
   reveal    { index }                                                  재생 중인 줄이 보이게
   metaRefresh { running, percent }                                     보는 목록의 메타 정보를 다시 읽는 중(0…100) · 끝남(running
                                                                        false). 도는 동안 3초마다 · 끝나면 list 도 온다(library)
   queue     getQueue 와 같은 꼴                                          재생 큐가 바뀌었다(library)
   library   { rev }                                                    라이브러리가 바뀌었다(곡 · 재생 횟수 · 별점) — 노드를 다시 읽는다
   folders   { rev, roots }                                             등록 폴더가 바뀌었다(library.paths)
   eq        getEQ 와 같은 꼴 · output getOutput 과 같은 꼴                 (audio)
   lyrics    { synced, rev, lines }                                     곡이 바뀌어 가사를 다시 읽었다(lyrics) — 가사 전체
   lyricsLine { rev, index, time, end, text, position }                 가사 싱크(lyrics) — 앱이 재생 위치(소수 초, 오디오 시계)로
                                                                        지금 줄을 정해 **줄이 바뀔 때만** 보낸다(시크 · 곡 바뀜 ·
                                                                        멈춤 포함). index 는 getLyrics 의 lines 자리(-1: 첫 줄 전 ·
                                                                        시간 없는 가사 · 멈춤), rev 가 받아 둔 가사와 다르면 버린다.
                                                                        time ~ end 가 그 줄의 구간(end: 다음 줄 · 마지막이면 곡 길이),
                                                                        position 은 보낸 때의 재생 위치 — 줄 안 진행(노래방 칠하기)을
                                                                        그 사이 시계로 이어 그린다. 0.1초 앞당겨 보낸다. 같은 줄 안에서
                                                                        시크하거나 멈췄다 다시 틀면 같은 index 로 다시 보낸다(position 갱신)
   levels    { left, right }(0…1) · spectrum { bands: [0…1] }           신청했을 때만(audio). bands 는 31.5 Hz ~ 16 kHz 24 대역
                                                                        (−60 ~ 0 dBFS → 0…1, 왼쪽 · 오른쪽 평균)
             spectrum.fine { bands, left, right, freqs, floor }        subscribe 에 detail: "fine" 일 때(features "spectrumFine").
                                                                        25 Hz ~ 20 kHz 를 1/6 옥타브로 59 대역 — 한 프레임을 이으면
                                                                        곡선이 된다. freqs: 가운데 주파수(Hz, 로그 간격), 값은
                                                                        floor(−80) ~ 0 dBFS → 0…1(대역 에너지), bands 는 L · R 평균
   appearance { dark, accent }                                          다크 모드 · 강조색
   drop      { state: "over"|"leave"|"done", zone, kind, count? }     파인더 파일을 놓을 자리 위에 있다(over — zone 은 setDropZones
                                                                        의 자리 번호) · 벗어났다(leave, zone -1) · 놓았다(done, count 는
                                                                        파일 · 폴더 수). 받을 수 없는 자리면 over 가 오지 않는다.
                                                                        SDK 는 그 요소에 .pine-drop-over 를 건다
   settings  { values, schema }                                         MyPlayer 설정이 바뀌었다(설정 시트 · myplayer.setSetting)
                                                                        SDK 는 schema 의 cssVar 에 값을 바로 건다

 권한(MyPlayer manifest 의 permissions) — 없으면 명령은 "permission denied" 로 거절되고 이벤트는 오지 않는다.
   playback      playIndex · togglePlay · next · prev · seek · setVolume · toggleMute · toggleShuffle · cycleRepeat ·
                 stop · seekBy · setRepeat · setShuffle, 이벤트 playback · track · time
   library       getItems · getItem · getSubtracks · search · getPlaylists · openPlaylist · getQueue · reserve · library.*,
                 이벤트 list · playlists · reveal · queue · library. 라이브러리 목록의 Item 에는 plays(재생 횟수) · rating(별점)
   artwork       getArtwork · pine://artwork/current, 이벤트 artwork({url: "pine://artwork/current?rev=N"})
   audio         getEQ · setEQPreset · getOutput · subscribe levels/spectrum, 이벤트 eq · output · levels · spectrum
   lyrics        getLyrics · getLyricsLine, 이벤트 lyrics · lyricsLine
   library.paths 항목 · 곡의 path(없으면 ""), 제목이 비었을 때 파일 이름으로 채우기, folders.* · 이벤트 folders — 사용자가 허락해야
   (권한 없이) hello · getState · myplayer.* · window.* · app.* · appearance · settings · drop
 명령은 초당 200개까지(넘으면 "rate limited").

 번호는 늘 **보는 목록의 인덱스**(DGGLOBAL curPlayList 의 자리)다 — 웹이 정렬 · 검색해 보여 줘도 그 값을 그대로 쓴다.
 명령은 메인 스레드에서 처리한다. 재생 조정은 DGPlaybackController, 목록은 DGPlaylistService · DGPlaylistEditing,
 지금 곡 표시는 DGNowPlayingDisplay — 이 창은 다른 창을 모른다(D3).
```

## 6. 권한

`permissions` 에 적은 것만 준다. 없으면 명령은 `permission denied` 로 거절되고 이벤트는 오지 않는다.

| 권한 | 주는 것 | 사용자에게 묻나 |
|---|---|---|
| `playback` | 재생 조작 · 상태 | 아니오 |
| `library` | 목록 · 재생목록 · 큐(파일 위치 없이) | 아니오 |
| `artwork` | 앨범아트 | 아니오 |
| `audio` | EQ · 출력 정보 · 레벨 미터 · 스펙트럼 | 아니오 |
| `lyrics` | 가사 | 아니오 |
| `library.paths` | 곡 파일 경로 · 이름 | **예** |
| `network` 의 주소 | 그곳 접속 | **예** |

곡마다의 앨범아트: `artwork` 권한이면 목록 항목에 `art`(`pine://artwork/item/<id>`)가 붙는다 — `?size=64…640` 을 붙여 `<img>` 로
쓰고, 그림이 없는 곡은 404 이므로 `onerror` 로 빈 그림을 그린다. 보이는 곡만 그린다(예: 기본 제공 갤러리 MyPlayer).

밖으로 나가는 읽기(fetch · 그림 · 소켓)는 모두 막혀 있다 — `myplayer:` · `pine:` · `data:` · `blob:` 과 허락받은 주소만.

## 7. 창

- `titlebar: "standard"` — 보통 제목 막대.
- `"transparent"` — 내용이 제목 막대 밑까지 온다. 신호등 단추 자리는 `var(--pine-titlebar-height)`(28px).
- `"hidden"` — 단추도 숨는다. 창을 끌 곳에 `data-pine-drag` 를 단다(안의 단추 · 입력은 빠진다,
  빼고 싶은 것은 `data-pine-drag="off"`). 하나도 없으면 맨 위 28px 로 끈다.
- `Pine.call("window.setSize", {width, height})` · `window.setAlwaysOnTop` · `window.minimize` · `window.close`.

## 8. 개발 모드

창 메뉴 › 마이 플레이어 › **MyPlayer 개발 모드**(Pro). 켜면:

- 오른쪽 버튼 › **요소 검사**(Safari 의 개발자 메뉴에서도).
- MyPlayer 폴더의 파일을 저장하면 바로 다시 읽는다. 손으로는 **MyPlayer 다시 읽기**(⌥⌘R).
- `console.*` · 잡지 못한 오류 · `Pine.call("myplayer.log", {level, message})` 가 앱 로그
  `~/Music/PinePlayerPro/pineplayerpro.log` 에 `[myplayer <id>]` 로 남는다.
- 거절된 명령과 오류가 창 오른쪽 위에 잠깐 뜬다.
- `hello` 가 5초 안에 오지 않아도 Standard로 돌아가지 않는다(고치면 다시 읽힌다).

## 9. 나누기

`.myplayer`(예전 `.pineskin`)는 MyPlayer 폴더를 zip 한 것이다. **MyPlayer 내보내기…** 로 만들거나 폴더를 압축해 확장자를 바꾼다.
받은 사람이 두 번 누르거나 **MyPlayer 설치…** 로 열면 이름 · 판 · 만든 이 · 권한을 보여 주고 묻는다.
같은 id 가 이미 있으면 업데이트한다(동의 · 설정은 남는다). 앱과 함께 온 MyPlayer의 id 는 쓸 수 없다.

꾸러미는 풀기 전에 모두 검사한다 — 폴더 밖 경로(`..` · 절대 경로 · `\`), 링크, 암호, zip64 는 거절,
파일 2000개 · 한 파일 32MB · 모두 64MB 까지.
