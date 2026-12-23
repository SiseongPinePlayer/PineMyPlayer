/**
 * pine.d.ts — MyPlayer SDK(pine://sdk/pine.js) 형 정의. MyPlayer 폴더에 두면 편집기가 자동 완성을 해 준다.
 * 약속의 기준은 앱의 DGWebPlayerBridge.h — 이 파일은 그것을 옮겨 적은 것이다(브리지 판 2).
 * v2 에만 있는 것은 hello.version >= 2 나 features 로 확인한다.
 */

export type RepeatMode = 0 | 1 | 2 | 3;   // 없음 · 한 곡 · 전체 · 목록 1회

export interface Playback { state: "playing" | "paused" | "stopped"; shuffle: boolean; repeat: RepeatMode; volume: number; muted: boolean; }
/** index 는 보는 목록 안의 재생 줄(-1 이면 없음). path 는 library.paths 권한이 없으면 "". */
/** subtrack: 그 줄이 CUE · SACD ISO 면 지금 울리는 안의 곡(1부터), 아니면 0(features "subtracks"). */
export interface Track { title: string; artist: string; album: string; format: string; index: number; path: string; subtrack?: number; }
export interface Time { position: number; duration: number; }
/** url 은 pine://artwork/current?rev=N(그림이 없으면 null). */
export interface Artwork { url: string | null; }
/** rev 는 목록 내용이 바뀔 때마다 오른다(v2). kind · source 는 features "library" 가 있을 때 —
 *  source 는 연 라이브러리 노드 · 폴더의 id(아니면 null). 고른 노드를 표시하는 데 쓴다. */
export type ListKind = "playlist" | "apple" | "library" | "folder" | "other";
export interface ListInfo { name: string; apple: boolean; count: number; rev?: number; kind?: ListKind; source?: string | null; }
/** playlists: 목록마다 대표 그림(artwork 권한이면 art — `${art}?size=…`, 그림이 없으면 404). 목록을 고치면 주소가 바뀐다. */
export interface Playlists { names: string[]; current: string | null; playlists?: { name: string; art?: string }[]; }
/** 보는 목록의 한 곡. index 가 명령에 쓰는 번호. path 는 library.paths 권한이 없으면 "". */
/** id(v2)는 목록이 바뀌어도 그 곡을 가리킨다. */
export interface Item {
  index: number; id: string; title: string; artist: string; album: string; time: number; type: string; path: string;
  /** artwork 권한이면 곡의 앨범아트 — `${art}?size=64…640`(긴 변 픽셀). 그림이 없거나 읽을 수 없으면 404(img 의 onerror). */
  art?: string;
  /** 라이브러리 목록(library.open)이면 재생 횟수 · 별점 0–5. */
  plays?: number; rating?: number;
  /** CUE 시트 · SACD ISO — 파일 하나에 여러 곡. 안의 곡은 getSubtracks, 틀 때는 playIndex { index, track }. */
  subtracks?: boolean;
}
/** CUE · ISO 안의 한 곡. track 은 1부터, time 은 모르면 0. */
export interface Subtrack { track: number; title: string; artist: string; time: number; }
/** 라이브러리 노드 — id 는 불투명한 글(받은 그대로 library.open 에). */
export interface LibraryNode { id: string; name: string; tracks?: number; }
export interface SmartList extends LibraryNode {
  key: "all" | "newest" | "random" | "recentlyPlayed" | "everPlayed" | "mostPlayed" | "neverPlayed" | "favourites" | "leastFavourites";
}
export interface Artist extends LibraryNode { albums: number; tracks: number; }
/** art 는 artwork 권한이면 앨범 그림(`${art}?size=…`, 없으면 404). artist 는 가수 id. */
export interface Album extends LibraryNode { artist: string; tracks: number; art?: string; /** 모든 앨범으로 받을 때 가수 이름 */ artistName?: string; }
/** 폴더 — id 는 "folder:<경로>". kind 는 뿌리(folders.getRoots)에만. */
export interface Folder { id: string; name: string; path: string; kind?: "registered" | "home" | "volume"; }
export interface Opened { id: string; name: string; count: number; }
/** 재생 큐 — attached 면 보는 목록이 곧 큐(곡은 getItems), 아니면 items 로 준다. reserved 는 다음에 틀 줄(-1 없음).
 *  upNext: 다음에 나올 곡들의 큐 인덱스(100개까지, 예약 → 한 곡 반복 → 셔플 → 순서대로). 셔플은 앱이 한 바퀴의 순서를
 *  미리 정해 두므로 그대로 나온다. */
export interface Queue { attached: boolean; source: string; index: number; reserved: number; count: number;
  shuffle?: boolean; upNext?: number[]; items?: Item[]; }
export interface Appearance { dark: boolean; accent: string; }
export interface EQ { mode: "bitPerfect" | "equalizer" | "hqFilter"; presets: string[]; current: string | null; }
export interface Output { device: string; sampleRate: number; sourceRate: number; bits: number; format: string; }
/** time 이 -1 이면 시간 없는 가사(synced false). 줄은 시각 순. words 는 확장 LRC 의 낱말 시각. rev 는 가사가 바뀔 때마다 오른다. */
export interface LyricsWord { time: number; text: string; }
export interface Lyrics { synced: boolean; rev?: number; lines: { time: number; text: string; words?: LyricsWord[] }[]; }
/** 가사 싱크(features "lyricsSync") — 앱이 오디오 시계로 지금 줄을 정해 줄이 바뀔 때만 보낸다.
 *  index 는 Lyrics.lines 의 자리(-1: 첫 줄 전 · 시간 없는 가사 · 멈춤). rev 가 받아 둔 Lyrics.rev 와 다르면 버린다.
 *  time ~ end 가 그 줄의 구간, position 은 보낸 때의 재생 위치(초) — 줄 안 진행은 그 뒤로 MyPlayer가 시계로 잇는다. */
export interface LyricsLine { rev: number; index: number; time: number | null; end: number | null; text: string; position: number; }
export interface Levels { left: number; right: number; }
export interface SpectrumFine {
  /** 25 Hz ~ 20 kHz, 1/6 옥타브 59 대역 — floor ~ 0 dBFS → 0…1 */
  bands: number[]; left: number[]; right: number[];
  /** 대역의 가운데 주파수(Hz, 로그 간격) */
  freqs: number[];
  /** 0 이 되는 dBFS(−80) */
  floor: number;
}
export interface Spectrum { bands: number[]; /** subscribe 에 detail: "fine" 일 때 */ fine?: SpectrumFine; }
export interface Rect { x: number; y: number; width: number; height: number; }

export type SettingType = "color" | "bool" | "choice" | "number" | "text";
export interface SettingSchema {
  key: string; type: SettingType; label: string; default: SettingValue;
  options?: { value: string; label: string }[]; min?: number; max?: number; step?: number; unit?: string;
  /** 있으면 SDK 가 값을 이 CSS 변수에 바로 건다(number 는 unit 을 붙인다, bool 은 1 / 0). */
  cssVar?: string;
}
export type SettingValue = string | number | boolean | null;
export interface Settings { values: Record<string, SettingValue>; schema: SettingSchema[]; }

export type Permission = "playback" | "library" | "artwork" | "library.paths" | "audio" | "lyrics";
export interface Hello {
  version: number; app: string; features: string[];
  myplayer: { id: string; name: string; version: string } | null;
  /** @deprecated 예전 이름 — myplayer 를 쓴다. */
  skin: { id: string; name: string; version: string } | null;
  permissions: Permission[]; settings: Settings;
  /** v2 — manifest window.titlebar */
  window?: { titlebar: "standard" | "transparent" | "hidden" };
  /** 앱이 쓰는 언어("en" · "ko" · "ja" · "de" · "fr" · "es" · "zh-Hans" · "zh-Hant" · "ru"), features "i18n". */
  language?: string;
}

export interface Commands {
  hello: [{}, Hello];
  getState: [{}, { playback?: Playback; track?: Track; list?: ListInfo }];
  getPlaylists: [{}, Playlists];
  getItems: [{ offset?: number; limit?: number }, Item[]];
  getItem: [{ id: string }, Item];
  getSubtracks: [{ index: number }, Subtrack[]];
  /** 그 줄의 곡 메뉴를 앱이 마우스 자리에 띄운다 — 재생 · 메타 정보 편집 · Finder 에서 보기 · 메타 정보 업데이트(features "itemMenu"). */
  showItemMenu: [{ index: number }, boolean];
  /** 보는 목록 곡들의 메타 정보를 파일에서 다시 읽는다(features "itemMenu"). 읽는 중이면 "busy". */
  refreshMetadata: [{}, boolean];
  search: [{ text: string; limit?: number }, Item[]];
  getQueue: [{}, Queue];
  reserve: [{ index: number }, number];
  getEQ: [{}, EQ]; setEQPreset: [{ name: string }, string];
  getOutput: [{}, Output]; getLyrics: [{}, Lyrics]; getLyricsLine: [{}, LyricsLine];
  subscribe: [{ event: "time" | "levels" | "spectrum"; hz?: number; detail?: "fine" }, number];
  unsubscribe: [{ event: "time" | "levels" | "spectrum" }, number];
  stop: [{}, true]; seekBy: [{ seconds: number }, true];
  setRepeat: [{ mode: RepeatMode }, RepeatMode]; setShuffle: [{ on: boolean }, boolean];
  "window.setSize": [{ width: number; height: number }, true];
  "window.minimize": [{}, true]; "window.close": [{}, true];
  "window.setAlwaysOnTop": [{ on: boolean }, boolean];
  "window.setDragRegions": [{ rects: Rect[]; exclude?: Rect[] }, number];
  /** 파인더 파일을 놓을 자리(features "fileDrop"). SDK 가 data-pine-drop 요소로 알아서 보낸다. */
  "window.setDropZones": [{ zones: (Rect & { kind: DropKind })[] }, number];
  "app.openPreferences": [{}, true]; "app.openEqualizer": [{}, true];
  "app.switchWindow": [{ to: "player" | "files" }, true];
  "myplayer.log": [{ message: string; level?: "info" | "warn" | "error" }, true];
  getArtwork: [{}, string | null];   // data:image/jpeg URL
  openPlaylist: [{ name: string }, boolean];
  /** 라이브러리 · 폴더(features "library" · "folders"). folders.* 는 library.paths 권한. */
  "library.getSmartLists": [{}, SmartList[]];
  "library.getArtists": [{}, Artist[]];
  /** artist 없이 부르면 모든 앨범(artistName 이 붙는다) */
  "library.getAlbums": [{ artist?: string } | void, Album[]];
  "library.getGenres": [{}, LibraryNode[]];
  "library.open": [{ id: string }, Opened];
  "library.setRating": [{ index: number; rating: 0 | 1 | 2 | 3 | 4 | 5 }, number];
  "folders.getRoots": [{}, Folder[]];
  "folders.getChildren": [{ id: string }, Folder[]];
  "folders.open": [{ id: string }, Opened];
  "folders.requestAccess": [{ id: string }, boolean];
  /** within: 검색으로 거른 줄들(보는 목록 인덱스) — 그 곡들만 "검색 결과" 목록으로 열고 그 안에서 튼다(library 권한) */
  playIndex: [{ index: number; within?: number[]; track?: number }, boolean];
  togglePlay: [{}, true]; next: [{}, true]; prev: [{}, true];
  seek: [{ position: number }, true];
  setVolume: [{ value: number }, number];
  toggleMute: [{}, true]; toggleShuffle: [{}, true]; cycleRepeat: [{}, true];
  "myplayer.getSettings": [{}, Settings];
  "myplayer.setSetting": [{ key: string; value: SettingValue }, Settings];
  /** @deprecated 예전 이름 — 앱은 skin.* 을 myplayer.* 로 받는다. */
  "skin.log": [{ message: string; level?: "info" | "warn" | "error" }, true];
  /** @deprecated */ "skin.getSettings": [{}, Settings];
  /** @deprecated */ "skin.setSetting": [{ key: string; value: SettingValue }, Settings];
}

/** 놓을 자리 — playlists: 새 재생목록을 만들어 넣는다 · items: 보는 목록(저장한 재생목록) 끝에 넣는다. */
export type DropKind = "playlists" | "items";
/** 파인더 파일을 끄는 중(features "fileDrop"). zone 은 setDropZones 의 자리 번호(leave 면 -1). 파일 경로는 오지 않는다. */
export interface Drop { state: "over" | "leave" | "done"; zone: number; kind: DropKind | null; count?: number }

export interface Events {
  playback: Playback; track: Track; time: Time; artwork: Artwork; list: ListInfo; playlists: Playlists;
  reveal: { index: number }; settings: Settings; drop: Drop;
  /** 메타 정보를 다시 읽는 중(percent 0…100) · 끝남(running false) — 끝나면 list · items 가 다시 온다. */
  metaRefresh: { running: boolean; percent: number };
  queue: Queue; appearance: Appearance; eq: EQ; output: Output; lyrics: Lyrics; lyricsLine: LyricsLine;
  /** 라이브러리가 바뀌었다(곡 · 재생 횟수 · 별점) — 노드를 다시 읽는다. */
  library: { rev: number };
  /** 등록 폴더가 바뀌었다(library.paths). */
  folders: { rev: number; roots: Folder[] };
  /** subscribe 해야 온다. */
  levels: Levels; spectrum: Spectrum;
  /** SDK 이벤트 — 보는 목록의 곡을 다시 읽었다. newList 면 다른 목록이 열렸다. */
  items: { items: Item[]; name: string; newList: boolean };
}

export interface PineSDK {
  /** 명령을 보내고 답을 기다린다. 권한이 없으면 "permission denied", 초당 200개를 넘으면 "rate limited" 로 거절. */
  call<K extends keyof Commands>(cmd: K, args?: Commands[K][0]): Promise<Commands[K][1]>;
  send<K extends keyof Commands>(cmd: K, args?: Commands[K][0]): void;
  /** 이벤트를 받는다. 돌려준 함수를 부르면 끊는다. */
  on<K extends keyof Events>(event: K, fn: (payload: Events[K]) => void): () => void;
  /** 검색으로 거른 곡들(within: 보는 목록 인덱스)만 "검색 결과" 목록으로 열고 index 를 튼다. 보던 목록을 기억한다(library 권한). */
  playWithin(index: number, within: number[]): Promise<boolean>;
  /** 지금 보는 목록이 playWithin 으로 연 "검색 결과"인가 */
  inSearchResults(): boolean;
  /** 검색 결과에서 보던 목록으로 돌아간다 — 검색어를 바꾸거나 지울 때. 돌아갈 곳이 없으면 false. */
  leaveSearchResults(): Promise<boolean>;
  /** 신청형 이벤트를 받는다(hz 는 time 30, levels · spectrum 60 까지). 돌려준 함수를 부르면 끊고, 받는 쪽이 없으면 신청을 거둔다. */
  subscribe<K extends "time" | "levels" | "spectrum">(event: K, fn: (payload: Events[K]) => void, hz?: number, opts?: { detail?: "fine" }): () => void;
  /** 받은 마지막 값. */
  last: Partial<Events>;
  /** 연결이 끝나면 hello 의 답(앱 밖에서 열면 null). */
  ready: Promise<Hello | null>;
  /** hello 의 features 에 있나(연결 전엔 false). */
  hasFeature(name: string): boolean;
  settings: Record<string, SettingValue>;
  myplayer: Hello["myplayer"];
  /** @deprecated 예전 이름 — myplayer 와 같다. */
  skin: Hello["myplayer"];
  permissions: Permission[];
  /** 보는 목록의 곡(목록 순서) — 부품들이 같이 쓴다. */
  items: Item[];
  formatTime(seconds: number): string;
  /** 앱이 쓰는 언어(features "i18n" — 페이지가 읽히기 전부터 안다). <html lang> 에도 건다. */
  language: string;
  /** 영어 글 → 지금 말. manifest localizations.<언어>.strings → SDK 번역 → 그대로. {이름} 은 values 로 바꾼다. */
  t(text: string, values?: Record<string, string | number>): string;
  /** 요소 안의 data-pine-i18n 글과 title · placeholder · aria-label · alt 를 옮긴다(스크립트로 나중에 만든 HTML 에). */
  translate(root: Element | Document): void;
}

declare global {
  interface Window { Pine: PineSDK; }
  const Pine: PineSDK;

  /** 부품 — HTML 만으로 쓴다. shadow DOM 없이 그리므로 .pine-* class 로 꾸민다. */
  interface HTMLElementTagNameMap {
    "pine-now-playing": HTMLElement;   // fields="title subtitle format" (artist · album 도)
    "pine-artwork": HTMLElement;
    "pine-transport": HTMLElement;     // buttons="shuffle prev play next repeat" — 셔플은 켜지면 .on, 반복은 .on · data-repeat="0|1|2|3"(끔 · 한 곡 · 전체 · 목록 한 번)
    "pine-seek": HTMLElement;          // times="off" 면 시간 글을 감춘다
    "pine-time": HTMLElement;          // show="position | duration | remaining"
    "pine-volume": HTMLElement;
    "pine-playlists": HTMLElement;     // art="off" · art-size="64" — 목록마다 img.pine-playlist-art
    "pine-list-info": HTMLElement;
    "pine-search": HTMLElement;        // for="<pine-tracklist 의 id>"(없으면 첫 곡 표)
    "pine-tracklist": HTMLElement & {   // columns="index title artist album time type"
      readonly items: Item[]; readonly view: Item[]; selected: number;
      setFilter(text: string): void; sortBy(key: string): void; play(index: number): void;
    };
    "pine-levels": HTMLElement;        // hz="30" — audio 권한
    "pine-spectrum": HTMLElement;      // hz="30" detail="fine" draw="bars" channel="left|right" — audio 권한
    "pine-lyrics": HTMLElement;        // lyrics 권한 — 지금 줄 .current(--pine-line-duration), scroll="off"
    "pine-caption": HTMLElement;       // 가사 자막 — next="off" · karaoke="off", lyrics 권한
    "pine-library": HTMLElement;       // groups="smart artists albums genres" · collapsed="artists albums genres" · smart-title · artists-title · albums-title · genres-title
    "pine-folders": HTMLElement;       // library.paths 권한
  }
}
