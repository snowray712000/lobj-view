#!/usr/bin/env bash
# 在 tmux 的 detached session 裡啟動 lobj-view。
#
#   ./start.sh                       互動模式（每項顯示預設值，直接 Enter 採用）
#   ./start.sh -y                    全部用上次的值或預設（沒有 TTY 時自動視為 -y）
#   ./start.sh --dir /data --host 127.0.0.1,192.168.1.5 --port 8080 -y
#   START_DIR=/data ./start.sh -y    也可用環境變數 START_DIR / START_HOST / START_PORT
#   ./start.sh --restart             已在執行時直接關閉並重啟（-r 也可）；互動模式不加也會問
#   ./start.sh --name other          自訂 tmux session 名稱（預設 lobj-view）
#   ./start.sh --dev                 dev 模式：前景 cargo run --release，預設 port 8079，不用 tmux（--release 回到預設模式）
#   lobj-view --start [同上的參數]    用內嵌在執行檔裡的這支腳本啟動（不需要另外下載；--dev 不能用）；停止：lobj-view --stop
#
# 預設值：上次的輸入（記在 ~/.config/lobj-view/start.env，不含密碼）；沒有的話 dir = 執行時所在的資料夾，host = 127.0.0.1。
# host 可多選（例如輸入 1,3,4 或 1 3 4，也可直接輸入 IP）；選 0.0.0.0 就不用再選其他。
# 管理密碼：登入網頁後才有管理權限（更新、壓縮、同步、刪除、轉檔…）。只存 argon2 雜湊，不存明文。
# 只用 bash 3.2 相容語法（macOS 內建 bash）。
set -euo pipefail
ORIG_PWD=$PWD
cd "$(dirname "$0")"

APP=lobj-view
PW_ENV=LOBJ_VIEW_ADMIN_PASSWORD
# 由 `lobj-view --start` 啟動時，LOBJ_VIEW_EXE 是執行檔的完整路徑、LOBJ_VIEW_STATE_DIR 是設定資料夾
EMBEDDED=${LOBJ_VIEW_EXE:-}
STATE_DIR=${LOBJ_VIEW_STATE_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/lobj-view}
mkdir -p "$STATE_DIR"
STATE_FILE=$STATE_DIR/start.env
if [ -n "$EMBEDDED" ]; then
  START_HINT="lobj-view --start"; STOP_HINT="lobj-view --stop"; STOP_CMD=("$EMBEDDED" --stop)
else
  START_HINT="./start.sh"; STOP_HINT="./stop.sh"; STOP_CMD=(./stop.sh)
fi
DEF_PORT=8080
DEF_PORT_DEV=8079

die() { echo "錯誤: $*" >&2; exit 1; }

usage() { sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'; }

# ---------------------------------------------------------------- 參數
NAME=$APP
RESTART=0
YES=0
SET_DIR=""; SET_HOST=""; SET_PORT=""; SET_MODE=""
MODE=${START_MODE:-}; [ -z "$MODE" ] || SET_MODE=1
SAVED_PORT_release=""; SAVED_PORT_dev=""
[ -z "${START_DIR:-}" ]  || SET_DIR=1
[ -z "${START_HOST:-}" ] || SET_HOST=1
[ -z "${START_PORT:-}" ] || SET_PORT=1
DIR=${START_DIR:-}; HOST=${START_HOST:-}; PORT=${START_PORT:-}

while [ $# -gt 0 ]; do
  case "$1" in
    --name) [ $# -ge 2 ] || die "--name 需要值"; NAME=$2; shift 2 ;;
    --dir)  [ $# -ge 2 ] || die "--dir 需要值";  DIR=$2;  SET_DIR=1;  shift 2 ;;
    --host) [ $# -ge 2 ] || die "--host 需要值"; HOST=$2; SET_HOST=1; shift 2 ;;
    --port) [ $# -ge 2 ] || die "--port 需要值"; PORT=$2; SET_PORT=1; shift 2 ;;
    --dev) [ -z "$EMBEDDED" ] || die "--dev 需要原始碼與 cargo，請在原始碼資料夾執行 ./start.sh --dev"; MODE=dev; SET_MODE=1; shift ;;
    --release) MODE=release; SET_MODE=1; shift ;;
    -r|--restart) RESTART=1; shift ;;
    -y|--yes) YES=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "未知參數: $1（--help 看用法）" ;;
  esac
done

# 沒有 TTY（例如 ssh host ./start.sh）時自動視為 -y
if [ ! -t 0 ]; then YES=1; fi

# 上次的值（start.env），只填沒被指定的
# 新位置還沒有檔案時，沿用舊位置（腳本旁或執行檔旁）的 .start.env
READ_FILE=$STATE_FILE
if [ ! -f "$READ_FILE" ]; then
  for f in ./.start.env "${EMBEDDED:+$(dirname "$EMBEDDED")/.start.env}"; do
    if [ -n "$f" ] && [ -f "$f" ]; then READ_FILE=$f; break; fi
  done
fi
if [ -f "$READ_FILE" ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
      START_DIR=*)  [ -n "$SET_DIR" ]  || DIR=${line#*=} ;;
      START_HOST=*) [ -n "$SET_HOST" ] || HOST=${line#*=} ;;
      START_PORT=*) SAVED_PORT_release=${line#*=} ;;
      START_PORT_DEV=*) SAVED_PORT_dev=${line#*=} ;;
      START_MODE=*) [ -n "$SET_MODE" ] || MODE=${line#*=} ;;
    esac
  done <"$READ_FILE"
fi
if [ -n "$EMBEDDED" ]; then MODE=release; SET_MODE=1; fi

# 預設值
[ -n "$DIR" ]  || DIR=$ORIG_PWD
[ -n "$HOST" ] || HOST=127.0.0.1
[ -n "$MODE" ] || MODE=release

# ---------------------------------------------------------------- 模式
if [ $YES = 0 ] && [ -z "$SET_MODE" ]; then
  echo "模式："
  echo "  1) release  tmux 背景執行，預設 port $DEF_PORT$([ "$MODE" = release ] && echo '  ← 目前')"
  echo "  2) dev      前景 cargo run --release，預設 port $DEF_PORT_DEV，不用 tmux，不會與 release 的 tmux 衝突$([ "$MODE" = dev ] && echo '  ← 目前')"
  read -r -p "選擇 [$MODE]: " ans
  case "$ans" in 1|release) MODE=release ;; 2|dev) MODE=dev ;; '') ;; *) die "未知模式: $ans" ;; esac
fi
case "$MODE" in release|dev) ;; *) die "未知模式: $MODE" ;; esac
if [ -z "$SET_PORT" ]; then
  if [ "$MODE" = dev ]; then PORT=${SAVED_PORT_dev:-$DEF_PORT_DEV}; else PORT=${SAVED_PORT_release:-$DEF_PORT}; fi
fi

# ---------------------------------------------------------------- tmux
if [ "$MODE" = release ]; then
if ! command -v tmux >/dev/null 2>&1; then
  echo "需要 tmux，請先安裝：" >&2
  if [ "$(uname)" = Darwin ]; then echo "  brew install tmux" >&2; else echo "  sudo apt install tmux" >&2; fi
  exit 1
fi

# 程式已結束、只剩 Pane is dead 的殘骸：直接清掉，不問
if tmux has-session -t "=$NAME" 2>/dev/null && [ "$(tmux display-message -p -t "=$NAME:" '#{pane_dead}' 2>/dev/null || echo 1)" = 1 ]; then
  tmux kill-session -t "=$NAME" 2>/dev/null || true
  echo "已清掉已結束的 tmux session「$NAME」"
fi

if tmux has-session -t "=$NAME" 2>/dev/null; then
  if [ $RESTART = 0 ] && [ $YES = 0 ]; then
    echo "tmux session「$NAME」已在執行。"
    echo "  1) 關閉並重新啟動"
    echo "  2) 不動，結束"
    echo "  3) 看它的畫面（tmux attach）"
    read -r -p "選擇 [1]: " ans
    case "${ans:-1}" in
      1) RESTART=1 ;;
      3) exec tmux attach -t "=$NAME" ;;
      *) exit 0 ;;
    esac
  fi
  if [ $RESTART = 1 ]; then
    "${STOP_CMD[@]}" --name "$NAME"
  else
    echo "tmux session「$NAME」已在執行。"
    echo "  查看: tmux attach -t $NAME"
    echo "  重啟: $START_HINT --restart"
    exit 0
  fi
fi
fi # release

# ---------------------------------------------------------------- 本機的 IPv4 位址
# 輸出「介面名 位址」，每行一個（不含 127.0.0.1，那個固定放第一個）
list_ips() {
  if command -v ip >/dev/null 2>&1; then
    ip -4 -o addr show 2>/dev/null | awk '{split($4,a,"/"); print $2, a[1]}'
  elif command -v ifconfig >/dev/null 2>&1; then
    ifconfig 2>/dev/null | awk '/^[A-Za-z0-9]/{i=$1; sub(":","",i)} /inet /{print i, $2}'
  fi | awk '$2 != "127.0.0.1"'
}

# ---------------------------------------------------------------- 互動
PW=""
if [ $YES = 0 ]; then
  # dir
  read -r -p "資料夾 dir [$DIR]: " ans
  [ -z "$ans" ] || DIR=$ans

  # host：可多選
  HV=("127.0.0.1"); HL=("本機（只有這台電腦連得到）")
  while read -r ifc ip; do
    [ -n "${ip:-}" ] || continue
    HV+=("$ip"); HL+=("$ifc")
  done < <(list_ips)
  HV+=("0.0.0.0"); HL+=("所有介面（區網都連得到；已選這個就不用再選其他）")

  echo "監聽位址 host（可多選，例如 1,3 或 1 3；也可直接輸入 IP）："
  i=0
  while [ $i -lt ${#HV[@]} ]; do
    mark=""
    case ",$HOST," in *",${HV[$i]},"*) mark="  ← 目前" ;; esac
    printf '  %d) %-15s %s%s\n' $((i + 1)) "${HV[$i]}" "${HL[$i]}" "$mark"
    i=$((i + 1))
  done
  read -r -p "選擇 [$HOST]: " ans
  if [ -n "$ans" ]; then
    picked=""
    for tok in $(printf '%s' "$ans" | tr ',' ' '); do
      case "$tok" in
        *[!0-9]*) v=$tok ;;
        *)
          [ "$tok" -ge 1 ] && [ "$tok" -le ${#HV[@]} ] || die "沒有第 $tok 項"
          v=${HV[$((tok - 1))]}
          ;;
      esac
      case ",$picked," in *",$v,"*) ;; *) picked=${picked:+$picked,}$v ;; esac
    done
    [ -z "$picked" ] || HOST=$picked
  fi

  read -r -p "Port [$PORT]: " ans
  [ -z "$ans" ] || PORT=$ans

  # 管理密碼：不存進 .start.env 或任何檔案；有輸入才交給 server
  read -r -s -p "管理密碼（Enter 沿用目前的；未設定過就是預設 admin）: " PW; echo
  if [ -n "$PW" ]; then
    read -r -s -p "再輸入一次: " PW2; echo
    [ "$PW" = "$PW2" ] || die "兩次輸入的密碼不同"
  fi
fi

# 0.0.0.0 已涵蓋所有介面，再綁其他位址同一個 port 會衝突
case ",$HOST," in
  *",0.0.0.0,"*) [ "$HOST" = "0.0.0.0" ] || echo "已選 0.0.0.0，其餘位址不需要另外監聽"; HOST=0.0.0.0 ;;
esac

# 驗證
[ -d "$DIR" ] || die "資料夾不存在: $DIR"
DIR=$(cd "$DIR" && pwd)
case "$PORT" in ''|*[!0-9]*) die "Port 必須是數字: $PORT" ;; esac

# 記住這次的輸入（不含密碼）
{
  echo "# start.sh / lobj-view --start 上次的輸入（自動產生，不含密碼）"
  echo "START_DIR=$DIR"
  echo "START_HOST=$HOST"
  if [ "$MODE" = dev ]; then
    echo "START_PORT=${SAVED_PORT_release:-$DEF_PORT}"
    echo "START_PORT_DEV=$PORT"
  else
    echo "START_PORT=$PORT"
    [ -z "$SAVED_PORT_dev" ] || echo "START_PORT_DEV=$SAVED_PORT_dev"
  fi
  echo "START_MODE=$MODE"
} >"$STATE_FILE"

# ---------------------------------------------------------------- 啟動
ARGS=(--dir "$DIR" --host "$HOST" --port "$PORT")

# dev：前景執行（Ctrl+C 結束），不碰 tmux
if [ "$MODE" = dev ]; then
  echo "dev 模式（前景，Ctrl+C 結束）：cargo run --release -- --dir $DIR --host $HOST --port $PORT"
  if [ -n "$PW" ]; then export "$PW_ENV=$PW"; fi
  exec cargo run --release -- "${ARGS[@]}"
fi
if [ -n "$EMBEDDED" ]; then
  # lobj-view --start：直接用目前這個執行檔
  CMD=("$EMBEDDED")
  WAIT=10
elif [ -x "./$APP" ]; then
  # 發佈包：執行檔與 start.sh 在同一層
  CMD=("./$APP")
  WAIT=10
elif [ -x "target/release/$APP" ]; then
  CMD=("target/release/$APP")
  WAIT=10
else
  echo "找不到 target/release/$APP，改用 cargo run --release（第一次會先編譯）"
  CMD=(cargo run --release --)
  WAIT=900
fi
cmdline=$(printf '%q ' "${CMD[@]}" "${ARGS[@]}")

fifo_dir=""
writer=""
cleanup() {
  if [ -n "$writer" ]; then kill "$writer" 2>/dev/null || true; fi
  if [ -n "$fifo_dir" ]; then rm -rf "$fifo_dir"; fi
}
trap cleanup EXIT

if [ -n "$PW" ]; then
  # 密碼經由 FIFO 交給 session 裡的程式：不出現在命令列（ps）也不落地成檔案
  fifo_dir=$(mktemp -d)
  chmod 700 "$fifo_dir"
  mkfifo -m 600 "$fifo_dir/pw"
  inner="IFS= read -r $PW_ENV < $(printf '%q' "$fifo_dir/pw"); export $PW_ENV; exec $cmdline"
else
  inner="exec $cmdline"
fi

# 先開一個空 session、設好 remain-on-exit，再換成真正的程式（程式立刻當掉也能看到畫面）
tmux new-session -d -s "$NAME" -x 220 -y 50 -c "$PWD" -e "PATH=$PATH"
tmux set-window-option -t "=$NAME:" remain-on-exit on >/dev/null
tmux respawn-pane -k -t "=$NAME:" -c "$PWD" bash -c "$inner"

if [ -n "$PW" ]; then
  printf '%s\n' "$PW" >"$fifo_dir/pw" &
  writer=$!
fi

# ---------------------------------------------------------------- 確認啟動成功
fail() {
  echo "啟動失敗：$*" >&2
  echo "---- tmux 畫面最後 40 行 ----" >&2
  tmux capture-pane -p -t "=$NAME:" -S -40 2>/dev/null | grep -v "^$" >&2 || true
  echo "----" >&2
  echo "查看: tmux attach -t $NAME    清除: $STOP_HINT --name $NAME" >&2
  exit 1
}

deadline=$((SECONDS + WAIT))
health_deadline=""
pane=""
while :; do
  pane=$(tmux capture-pane -p -t "=$NAME:" -S -200 2>/dev/null || true)
  dead=$(tmux display-message -p -t "=$NAME:" '#{pane_dead}' 2>/dev/null || echo 1)
  # 程式印出的網址（排除 ssh -L 的說明那行）
  urls=$(printf '%s\n' "$pane" | grep -v 'ssh -L' | grep -o 'https\{0,1\}://[^ ]*' | sort -u || true)
  if [ -n "$urls" ]; then
    [ -n "$health_deadline" ] || health_deadline=$((SECONDS + 10))
    if ! command -v curl >/dev/null 2>&1; then
      echo "（沒有 curl，略過 health check）"
      break
    fi
    ok=0
    for u in $urls; do
      if [ "$(curl -fsSk --max-time 2 "$u/api/health" 2>/dev/null || true)" = ok ]; then ok=1; break; fi
    done
    [ $ok = 0 ] || break
    [ "$SECONDS" -lt "$health_deadline" ] || fail "網址 10 秒內沒有回 ok（/api/health）"
  fi
  [ "$dead" != 1 ] || fail "程式已結束"
  [ "$SECONDS" -lt "$deadline" ] || fail "等待 $WAIT 秒仍未啟動"
  sleep 0.3
done

echo "已啟動 $APP"
echo "  資料夾:       $DIR"
echo "  tmux session: $NAME"
echo "  查看畫面:     tmux attach -t $NAME   （離開按 Ctrl+b 再按 d）"
if [ "$NAME" = "$APP" ]; then echo "  停止:         $STOP_HINT"; else echo "  停止:         $STOP_HINT --name $NAME"; fi
printf '%s\n' "$pane" | grep -E 'lobj-view[: ]|本機:|區網:|警告|注意|管理密碼' | sed 's/^/  /' || true
echo "  管理權限：在網頁右上方「登入」（沒登入仍可做原本就能做的事）"
