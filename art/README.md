# 게임 그림 (화풍 A, 납작한 아이콘)

## 파일

- `units/ally-push.png` 아군 밀치기
- `units/ally-swap.png` 아군 맞바꾸기
- `units/ally-guard.png` 아군 막기
- `enemies/enemy-dash.png` 적 돌진
- `enemies/enemy-bomb.png` 적 폭발
- `enemies/enemy-shooter.png` 적 사격
- `enemies/enemy-hole.png` 적 구멍
- `items/lantern-lit.png` 켜진 등불
- `items/lantern-out.png` 꺼진 등불 (#6B6A3A, 불꽃 없음, 금 간 선 하나)
- `items/shield.png` 방패
- `items/telegraph-arrow.png` 공격 예고 화살표 (오른쪽 기본형)
- `tiles/board.png` 판 빈칸 (#232838)
- `tiles/board-alt.png` 체크무늬 칸 (#2A3043)
- `tiles/rock.png` 바위 (#5A6378 + 45° 빗금)
- `tiles/tile-warning.png` 공격 예고 칸 (판 위에 #D55E00 30% + 빗금)
- `tiles/move-dot.png` 이동 가능 점 (#56B4E9, 배경 투명)
- `logo/logo.png` 제목 글자 「마지막 세 수」 + 등불 (1024×274, 배경 투명)

## 만든 방법

- 유닛, 적, 등불, 방패, 예고 화살표: `design/icons/*.svg`를 그대로 그림으로 바꿈(헤드리스 Edge로 2048px 렌더 후 축소). 옅은 그림자만 더함. 꺼진 등불은 `lantern.svg`에서 스크립트로 색을 바꾸고 불꽃을 빼고 금을 그려 만듦.
- 칸 그림: 스타일 가이드의 색 값으로 스크립트가 그림. 빗금은 이어 붙여도 끊기지 않음.
- 로고: Codex image_gen으로 마젠타 배경 위에 한 장 생성, 스크립트로 배경을 빼고 잘라 냄.

## 크기

- 칸 그림과 아이콘: 256×256 PNG. 아이콘은 투명 배경, 그림이 틀의 80%를 차지하고 가운데 놓임. 칸 그림은 불투명(이동 점만 투명).
- 로고: 가로 1024px, 투명 배경.

## 원본 위치

원본 시트, 중간 렌더, 스크립트는 저장소 밖 `C:\Projects\last-three-moves-art\`에 있음(`sheets/`, `render/`, `tools/`).
