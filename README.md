# Pine Player MyPlayers

Pine Player용 MyPlayer(웹 플레이어 디자인) 모음입니다.
Custom player designs (MyPlayers) for Pine Player on macOS.

## 설치 / Install

1. 아래 목록에서 `.myplayer` 파일을 내려받습니다. 전체 목록은 [Releases](../../releases/latest)에 있습니다.
2. 내려받은 파일을 더블클릭하면 Pine Player에 설치됩니다.
3. **윈도우 › 마이 플레이어**에서 이름을 골라 엽니다.

같은 MyPlayer의 새 버전을 설치하면 업데이트되고, 바꿔 둔 설정은 그대로 남습니다.

Download a `.myplayer` file, double-click it, then choose it in **Window › My Player**.

## MyPlayers

### Neon Tide

빛나는 네온 리본과 수면 반사가 음악에 맞춰 출렁이는 비주얼라이저  
[⬇ NeonTide.myplayer](../../releases/latest/download/NeonTide.myplayer)

<img src="docs/screenshots/NeonTide.jpg" alt="Neon Tide">

### Neon Tide 3D

WebGL 3D 장면 9개(크리스털, 성운, 터널, 지형, 프랙털, 붐박스, 오리, 고래, 소나무 숲)가 곡마다 랜덤으로 바뀌는 비주얼라이저  
[⬇ NeonTide3D.myplayer](../../releases/latest/download/NeonTide3D.myplayer)

<img src="docs/screenshots/NeonTide3D.jpg" alt="Neon Tide 3D" width="49%"> <img src="docs/screenshots/NeonTide3D-2.jpg" alt="Neon Tide 3D" width="49%">

### Marble Muse

대리석 흉상과 스펙트럼 링, 거울 바닥의 3D 무대  
[⬇ MarbleMuse.myplayer](../../releases/latest/download/MarbleMuse.myplayer)

<img src="docs/screenshots/MarbleMuse.jpg" alt="Marble Muse">

### Robo Groove

음악 템포에 맞춰 춤추는 3D 로봇  
[⬇ RoboGroove.myplayer](../../releases/latest/download/RoboGroove.myplayer)

<img src="docs/screenshots/RoboGroove.jpg" alt="Robo Groove">

### Reel Deck

세로형 클래식 오픈릴 테이프 덱  
[⬇ ReelDeck.myplayer](../../releases/latest/download/ReelDeck.myplayer)

<img src="docs/screenshots/ReelDeck.jpg" alt="Reel Deck">

### SpinRoom

앨범 색으로 물드는 방 안의 턴테이블  
[⬇ SpinRoom.myplayer](../../releases/latest/download/SpinRoom.myplayer)

<img src="docs/screenshots/SpinRoom.jpg" alt="SpinRoom">

### My Music Server

블랙 알루미늄 뮤직 서버 콘셉트, 전면 디스플레이와 L/R 애널라이저  
[⬇ MyMusicServer.myplayer](../../releases/latest/download/MyMusicServer.myplayer)

<img src="docs/screenshots/MyMusicServer.jpg" alt="My Music Server">

### Christmas Card

손글씨 크리스마스 카드  
[⬇ ChristmasCard.myplayer](../../releases/latest/download/ChristmasCard.myplayer)

<img src="docs/screenshots/ChristmasCard.jpg" alt="Christmas Card">

### Sunset

저녁 노을 그라데이션과 스펙트럼 (두 가지 버전)  
[⬇ Sunset.myplayer](../../releases/latest/download/Sunset.myplayer) · [⬇ Sunset2.myplayer](../../releases/latest/download/Sunset2.myplayer)

<img src="docs/screenshots/Sunset.jpg" alt="Sunset" width="300"> <img src="docs/screenshots/Sunset2.jpg" alt="Sunset" width="300">

### Standard Stamp

기본 플레이어에서 지금 곡의 앨범아트만 우표처럼 꾸민 테마  
[⬇ StandardStamp.myplayer](../../releases/latest/download/StandardStamp.myplayer)

> 스크린샷은 앱 없이 렌더링한 미리보기라 가짜 음악 데이터를 쓰고, 일부 화면은 아래쪽 컨트롤 바를 숨긴 상태입니다.

## 직접 고치기 / Develop

이 저장소를 `~/Music/PinePlayerPro/MyPlayer`에 clone하면 Pine Player가 폴더마다 MyPlayer 하나로 읽습니다.
**MyPlayer Developer Mode**를 켜면 파일을 저장할 때마다 바로 다시 불러옵니다.

```sh
tools/release.sh                       # 모든 MyPlayer를 검사하고 dist/ 에 패키징
tools/release.sh --publish v2026.12.23 # 패키징한 뒤 GitHub 릴리스를 만들어 파일을 첨부
```

`tools/release.sh`는 Pine Player가 이 폴더에 설치해 두는 제작 도구(`.claude/skills/pine-myplayer/scripts`)를 사용합니다.
업데이트를 배포할 때는 해당 MyPlayer `manifest.json`의 `version`을 올린 뒤 새 태그로 릴리스하세요.

## 사용한 외부 에셋 / Credits

- 3D 모델(CC0): Poly Haven의 Marble Bust 01, Boombox, Rubber Duck Toy, Bronze Whale Statue, three.js 예제의 RobotExpressive(Tomás Laulhé).
  자세한 출처는 각 폴더의 `CREDITS.txt`에 있습니다.
- 글꼴(SIL Open Font License): Christmas Card의 Nanum Pen Script, Yomogi, Long Cang, LXGW WenKai TC. 라이선스 전문은 `Christmas Card/fonts/OFL-*.txt`에 있습니다.

## 라이선스 / License

코드는 [MIT 라이선스](LICENSE)로 배포합니다. 함께 들어 있는 3D 모델(CC0, 각 폴더의 `CREDITS.txt`)과 글꼴(SIL OFL 1.1, `Christmas Card/fonts/OFL-*.txt`)은 MIT 라이선스에 포함되지 않으며 각자의 라이선스를 따릅니다.
Code is released under the [MIT License](LICENSE); bundled 3D models (CC0) and fonts (SIL OFL) keep their own licenses.
