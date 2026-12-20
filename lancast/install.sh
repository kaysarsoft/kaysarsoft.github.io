#!/usr/bin/env bash
###############################################################################
#
# LanCast Manager Script
#
# Version: 1.0.0
# Last Updated: 2026-12-19
#
# Description:
#   A management script for LanCast
#   Provides installation, update, uninstallation and management functions
#
# Requirements:
#   - Linux with systemd
#   - Root privileges for installation
#   - curl, tar
#   - x86_64 or arm64 architecture
#   - X11/Xorg desktop session (for screen capture)
#
# Repository:
#   https://gitee.com/kaysarsoft/LanCast
#   https://github.com/kaysarsoft/LanCast
#
###############################################################################

# 错误处理
handle_error() {
    local exit_code=$1
    local error_msg=$2
    echo -e "${RED_COLOR}错误：${error_msg}${RES}"
    exit "${exit_code}"
}

# 颜色与输出美化
RED_COLOR=$'\e[1;31m'
GREEN_COLOR=$'\e[1;32m'
YELLOW_COLOR=$'\e[1;33m'
CYAN_COLOR=$'\e[1;36m'
RES=$'\e[0m'

# 计算终端显示宽度（中文/全角按 2 列，用于对齐边框）
display_width() {
    if command -v od >/dev/null 2>&1 && command -v awk >/dev/null 2>&1; then
        printf '%s' "$1" | sed $'s/\033\\[[0-9;]*m//g' | LC_ALL=C od -An -v -tu1 | LC_ALL=C awk '
        { for (i = 1; i <= NF; i++)
            if ($i >= 194) w += 2
            else if ($i < 128) w += 1
        }
        END { print w + 0 }'
    else
        echo "${#1}"
    fi
}

# 顶部横幅
print_banner() {
    echo -e "${CYAN_COLOR}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RES}"
    echo -e "  ${GREEN_COLOR}LanCast${RES} 局域网屏幕共享 · 安装与管理脚本"
    echo -e "  由 ${YELLOW_COLOR}kaysar${RES} 开发 · ${CYAN_COLOR}https://kaysar.top${RES}"
    echo -e "${CYAN_COLOR}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RES}"
}

# 步骤提示
print_step() {
    echo -e "\n${CYAN_COLOR}▶ $1${RES}"
}

# 检查基础依赖
if ! command -v curl >/dev/null 2>&1; then
    handle_error 1 "未找到 curl 命令，请先安装"
fi

if ! command -v tar >/dev/null 2>&1; then
    handle_error 1 "未找到 tar 命令，请先安装"
fi

if ! command -v unzip >/dev/null 2>&1 && ! command -v python3 >/dev/null 2>&1; then
    handle_error 1 "未找到 unzip 或 python3 命令，请先安装（用于解压 zip 安装包）"
fi

# 配置部分
#######################
# GitHub 相关配置
# GH_PROXY 为默认 GitHub 加速代理地址，结尾必须带 /
GH_PROXY="https://v4.gh-proxy.org/"
GH_REPO="kaysarsoft/LanCast"
GITEE_REPO="kaysarsoft/LanCast"
GH_DOWNLOAD_URL="https://github.com/${GH_REPO}/releases/latest/download"
GITEE_LATEST_API="https://gitee.com/api/v5/repos/${GITEE_REPO}/releases/latest"
GITEE_DOWNLOAD_URL="https://gitee.com/${GITEE_REPO}/releases/download"

SERVICE_NAME="lancast"
SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}.service"
DEFAULT_PORT="5678"
CLI_PATH="/usr/local/bin/lancast"
#######################

# 检查 root 权限（菜单/命令中的写操作使用）
require_root() {
    if [ "$(id -u)" != "0" ]; then
        echo -e "${RED_COLOR}错误：该操作需要 root 权限，请使用 ${GREEN_COLOR}sudo lancast${RED_COLOR} 打开管理菜单后重试！${RES}"
        return 1
    fi
    return 0
}

# 运行服务的桌面用户（抓屏需要 X11 会话权限）
detect_desktop_user() {
    local u=""
    # 优先从会话进程推断当前已登录的桌面用户
    if command -v ps >/dev/null 2>&1; then
        u=$(ps -eo user,comm 2>/dev/null | awk '$2 ~ /^(ukui-session|xfce4-session|mate-session|gnome-session|ksmserver|startdde|plasmashell)$/ {print $1}' | grep -v '^root$' | head -n1)
    fi
    echo "$u"
}

if [ -n "${LANCAST_USER:-}" ]; then
    SERVICE_USER="$LANCAST_USER"
elif [ -n "${SUDO_USER:-}" ] && [ "${SUDO_USER}" != "root" ]; then
    SERVICE_USER="$SUDO_USER"
else
    SERVICE_USER="$(detect_desktop_user)"
    [ -z "$SERVICE_USER" ] && SERVICE_USER="root"
fi

if [ "$SERVICE_USER" = "root" ]; then
    SERVICE_HOME="/root"
else
    SERVICE_HOME="/home/${SERVICE_USER}"
fi

DISPLAY_NUM="${LANCAST_DISPLAY:-:0}"
XAUTHORITY_PATH="${LANCAST_XAUTHORITY:-${SERVICE_HOME}/.Xauthority}"
PORT="${LANCAST_PORT:-$DEFAULT_PORT}"

# 获取已安装的 LanCast 路径
GET_INSTALLED_PATH() {
    if [ -f "$SERVICE_FILE" ]; then
        installed_path=$(grep '^WorkingDirectory=' "$SERVICE_FILE" | head -n1 | cut -d'=' -f2)
        if [ -n "$installed_path" ] && [ -f "$installed_path/lancast-server" ]; then
            echo "$installed_path"
            return 0
        fi
    fi
    echo "/opt/lancast"
}

# 设置安装路径
if [ -z "${2:-}" ]; then
    INSTALL_PATH='/opt/lancast'
else
    INSTALL_PATH="${2%/}"
    if ! [[ $INSTALL_PATH == */lancast ]]; then
        INSTALL_PATH="${INSTALL_PATH}/lancast"
    fi

    parent_dir=$(dirname "$INSTALL_PATH")
    if [ ! -d "$parent_dir" ]; then
        mkdir -p "$parent_dir" || {
            echo -e "${RED_COLOR}错误：无法创建目录 $parent_dir${RES}"
            exit 1
        }
    fi

    if [ ! -w "$parent_dir" ]; then
        echo -e "${RED_COLOR}错误：目录 $parent_dir 没有写入权限${RES}"
        exit 1
    fi
fi

# 如果是更新、卸载或服务操作，使用已安装的路径
case "${1:-}" in
    update|uninstall|start|stop|restart|status|reset-password|logs)
        INSTALL_PATH=$(GET_INSTALLED_PATH)
        ;;
esac

# 已安装时从 service 文件读取当前端口（安装命令除外，避免覆盖自定义端口）
if [ -z "${LANCAST_PORT:-}" ] && [ "${1:-}" != "install" ] && [ -f "$SERVICE_FILE" ]; then
    svc_port=$(grep '^ExecStart=' "$SERVICE_FILE" | head -n1 | grep -o -- '--port [0-9]*' | awk '{print $2}')
    if [ -n "$svc_port" ]; then
        PORT="$svc_port"
    fi
fi

# 获取平台架构
if command -v arch >/dev/null 2>&1; then
    platform=$(arch)
else
    platform=$(uname -m)
fi

ARCH="UNKNOWN"
if [ "$platform" = "x86_64" ]; then
    ARCH=amd64
elif [ "$platform" = "aarch64" ] || [ "$platform" = "arm64" ]; then
    ARCH=arm64
fi

# 构建安装包文件名（与 GitHub / Gitee Release Assets 一致）
build_filename() {
    echo "lancast-linux-${ARCH}.zip"
}

# 打印帮助信息
print_usage() {
    print_banner
    echo
    echo "用法: $0 [命令] [安装路径]"
    echo "  $0                      交互菜单（直接运行 lancast 即可出现选项）"
    echo "  $0 install [安装路径]    安装 LanCast（默认 /opt/lancast）"
    echo "  $0 update               更新 LanCast（保留 lancast.db）"
    echo "  $0 uninstall            卸载 LanCast（会删除 lancast.db）"
    echo "  $0 start|stop|restart   启动 / 停止 / 重启服务"
    echo "  $0 enable|disable       开启 / 关闭开机自启（关机时自动停止）"
    echo "  $0 status               查看运行状态"
    echo "  $0 reset-password       重置后台密码（删除 lancast.db 后恢复 admin/kaysar123）"
    echo "  $0 logs                 查看最近日志"
    echo
    echo "可选环境变量："
    echo "  LANCAST_USER=<用户名>    指定运行服务的桌面用户（默认 sudo 用户或检测到的桌面用户）"
    echo "  LANCAST_DISPLAY=:0      指定 X 显示"
    echo "  LANCAST_PORT=5678       指定监听端口"
    echo
    echo "说明："
    echo "  安装后默认开机自启、后台常驻、关机自动停止；如需关闭自启请用 sudo lancast disable。"
    echo "  安装完成后在任意目录运行 lancast 即可打开管理菜单（1 安装 / 2 更新 / 3 卸载 / 4 状态 /"
    echo "  5 重置后台密码 / 6 启动 / 7 停止 / 8 重启 / 9 开启开机自启 / 10 关闭开机自启 / 0 退出）。"
    echo "  普通用户可以打开菜单和查看状态；安装、更新、卸载、启停、重置密码等写操作需要 root 权限，"
    echo "  请使用 sudo lancast。"
    echo
    echo "由 kaysar 开发 · https://kaysar.top"
}

# 权限和环境检查
if [ "${1:-}" = "-h" ] || [ "${1:-}" = "--help" ] || [ "${1:-}" = "help" ]; then
    print_usage
    exit 0
fi

# 权限检查（无参数菜单/状态/日志允许普通用户，其余操作需要 root）
if [ "$(id -u)" != "0" ]; then
    case "${1:-}" in
        "")
            # 已安装的 lancast 命令在无终端环境被调用：只打印帮助，不要求 root
            if [ ! -t 0 ] && [ "$(basename "$0")" = "lancast" ]; then
                print_usage
                exit 0
            fi
            # 无参数且为交互终端：进入管理菜单（写操作在菜单内再校验 root）
            if [ -t 0 ]; then
                :
            else
                # 非交互且不是 lancast 命令（如 curl ... | bash）：实际要安装，需要 root
                echo -e "\r\n${RED_COLOR}错误：安装 LanCast 需要 root 权限！${RES}\r\n"
                echo -e "提示：使用 ${GREEN_COLOR}sudo bash $0${RES} 重试\r\n"
                exit 1
            fi
            ;;
        status|logs)
            ;;
        *)
            echo -e "\r\n${RED_COLOR}错误：请使用 root 权限运行此命令！${RES}\r\n"
            echo -e "提示：使用 ${GREEN_COLOR}sudo $0 $1${RES} 重试\r\n"
            exit 1
            ;;
    esac
fi

if [ "$ARCH" = "UNKNOWN" ]; then
    echo -e "\r\n${RED_COLOR}出错了${RES}，一键安装目前仅支持 x86_64 和 arm64 平台。\r\n"
    echo -e "当前架构：$platform\r\n"
    exit 1
fi

if ! command -v systemctl >/dev/null 2>&1; then
    echo -e "\r\n${RED_COLOR}出错了${RES}，未找到 systemctl，无法确定你当前的 Linux 发行版是否支持 systemd。\r\n建议手动下载安装包解压运行。\r\n"
    exit 1
fi

if ! command -v sha256sum >/dev/null 2>&1; then
    echo -e "${YELLOW_COLOR}警告：未找到 sha256sum，将跳过安装包完整性校验${RES}"
fi

CHECK() {
    if [ "$SERVICE_USER" != "root" ] && [ ! -d "$SERVICE_HOME" ]; then
        echo -e "${RED_COLOR}错误：用户 ${SERVICE_USER} 的家目录 ${SERVICE_HOME} 不存在${RES}"
        echo -e "请通过 ${GREEN_COLOR}LANCAST_USER=<桌面用户名>${RES} 指定正确的桌面用户后重试"
        exit 1
    fi

    parent_dir=$(dirname "$INSTALL_PATH")
    if [ ! -d "$parent_dir" ]; then
        echo -e "${GREEN_COLOR}目录不存在，正在创建...${RES}"
        mkdir -p "$parent_dir" || {
            echo -e "${RED_COLOR}错误：无法创建目录 $parent_dir${RES}"
            exit 1
        }
    fi

    if [ -f "$INSTALL_PATH/lancast-server" ]; then
        echo -e "${YELLOW_COLOR}此位置已经安装：$INSTALL_PATH${RES}"
        echo -e "如需升级请使用更新命令，或使用其它安装路径"
        exit 0
    fi

    if [ ! -d "$INSTALL_PATH" ]; then
        mkdir -p "$INSTALL_PATH" || {
            echo -e "${RED_COLOR}错误：无法创建安装目录 $INSTALL_PATH${RES}"
            exit 1
        }
    fi

    echo -e "${GREEN_COLOR}安装目录准备就绪：$INSTALL_PATH${RES}"
}

# 下载函数（带重试，打印 URL）
download_file() {
    local url="$1"
    local output="$2"
    local attempts=3
    local i

    rm -f "$output"
    for i in $(seq 1 "$attempts"); do
        echo -e "${GREEN_COLOR}下载 (${i}/${attempts}): ${url}${RES}"
        if curl -fL --connect-timeout 15 --max-time 600 --retry 2 -o "$output" "$url"; then
            if [ -s "$output" ]; then
                return 0
            fi
        fi
        echo -e "${YELLOW_COLOR}下载失败，稍后重试...${RES}"
        sleep 2
    done

    rm -f "$output"
    return 1
}

# 获取 Gitee 最新 Release 的 tag
get_gitee_latest_tag() {
    local info tag
    info=$(curl -fsSL --connect-timeout 10 --max-time 20 "$GITEE_LATEST_API" 2>/dev/null) || return 1
    tag=$(echo "$info" | grep -o '"tag_name":"[^"]*"' | head -n1 | cut -d'"' -f4)
    [ -n "$tag" ] || return 1
    echo "$tag"
}

# 下载指定 URL，失败后按备选源顺序尝试
try_download_sources() {
    local dest="$1"
    shift
    local url
    for url in "$@"; do
        [ -z "$url" ] && continue
        if download_file "$url" "$dest"; then
            return 0
        fi
        echo -e "${YELLOW_COLOR}该源下载失败，尝试下一个源...${RES}"
    done
    return 1
}

# 选择一个下载地址并下载安装包
fetch_package() {
    local dest="$1"
    local filename github_url proxy_url gitee_url custom_proxy tag
    filename=$(build_filename)
    github_url="${GH_DOWNLOAD_URL}/${filename}"
    proxy_url="${GH_PROXY}${github_url}"

    echo -e "${GREEN_COLOR}当前架构: ${ARCH}，安装包: ${filename}${RES}"
    echo -e "${GREEN_COLOR}请选择下载源：${RES}"
    echo -e "  1. GitHub 加速代理（默认，${GH_PROXY}）"
    echo -e "  2. GitHub 直连（github.com）"
    echo -e "  3. Gitee 版本列表（gitee.com）"
    echo -e "  4. 自定义 GitHub 代理地址"
    read -r -p "请选择 [1-4，默认 1]: " download_choice || true

    gitee_url=""
    if tag=$(get_gitee_latest_tag); then
        gitee_url="${GITEE_DOWNLOAD_URL}/${tag}/${filename}"
    fi

    case "${download_choice:-1}" in
        2)
            if [ -n "$gitee_url" ]; then
                try_download_sources "$dest" "$github_url" "$proxy_url" "$gitee_url"
            else
                try_download_sources "$dest" "$github_url" "$proxy_url"
            fi
            ;;
        3)
            if [ -z "$gitee_url" ]; then
                echo -e "${YELLOW_COLOR}未查询到 Gitee 最新 Release，改用 GitHub 加速代理${RES}"
                try_download_sources "$dest" "$proxy_url" "$github_url"
            else
                try_download_sources "$dest" "$gitee_url" "$proxy_url" "$github_url"
            fi
            ;;
        4)
            read -r -p "请输入代理地址（https 开头，以 / 结尾，例如 https://v4.gh-proxy.org/）: " custom_proxy || true
            if [ -z "$custom_proxy" ]; then
                echo -e "${YELLOW_COLOR}未输入代理地址，使用默认代理：${GH_PROXY}${RES}"
                custom_proxy="$GH_PROXY"
            else
                case "$custom_proxy" in
                    */) ;;
                    *) custom_proxy="${custom_proxy}/" ;;
                esac
            fi
            custom_proxy="${custom_proxy}${github_url}"
            if [ -n "$gitee_url" ]; then
                try_download_sources "$dest" "$custom_proxy" "$github_url" "$gitee_url"
            else
                try_download_sources "$dest" "$custom_proxy" "$github_url"
            fi
            ;;
        *)
            # 1 或非法输入：默认 GitHub 加速代理
            if [ -n "$gitee_url" ]; then
                try_download_sources "$dest" "$proxy_url" "$github_url" "$gitee_url"
            else
                try_download_sources "$dest" "$proxy_url" "$github_url"
            fi
            ;;
    esac
}

# 写入后台常驻 start.sh（覆盖发布包中的前台脚本，确保关闭终端后服务继续运行）
write_start_script() {
    cat >"$INSTALL_PATH/start.sh" <<'STARTEOF'
#!/usr/bin/env bash
# 后台常驻启动 LanCast 局域网屏幕共享服务，关闭终端不影响运行
# 用法: bash start.sh [服务参数] [--fg]
#   bash start.sh                    # 后台启动（读 lancast.db，默认 0.0.0.0:5678）
#   bash start.sh --port 5680        # 后台启动并指定端口
#   bash start.sh --fg               # 前台运行（仅调试用，关闭终端会退出）
set -e
cd "$(dirname "$0")"

FG=0
args=()
for a in "$@"; do
  case "$a" in
    --fg|--foreground) FG=1 ;;
    *) args+=("$a") ;;
  esac
done

# 已由 systemd 托管时避免重复启动占用端口
if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet lancast 2>/dev/null; then
  echo "LanCast 已由系统服务运行中，请使用 sudo lancast stop 或 sudo lancast restart 管理"
  exit 0
fi

if [ -f lancast.pid ]; then
  oldpid="$(cat lancast.pid 2>/dev/null || true)"
  if [ -n "$oldpid" ] && tr '\0' ' ' < "/proc/$oldpid/cmdline" 2>/dev/null | grep -q "lancast-server"; then
    echo "LanCast 已在运行 (PID $oldpid)，如需重启请先执行: bash stop.sh"
    exit 0
  fi
  rm -f lancast.pid
fi

if [ ! -x ./lancast-server ]; then
  echo "未找到可执行文件，先编译…"
  bash build.sh
fi

# 首次运行会自动创建 lancast.db（若存在旧 config.json 会自动导入并改名为 .bak）
if [ "$FG" = "1" ]; then
  exec ./lancast-server "${args[@]}"
fi

if command -v setsid >/dev/null 2>&1; then
  setsid nohup ./lancast-server "${args[@]}" </dev/null >>lancast.log 2>&1 &
else
  nohup ./lancast-server "${args[@]}" </dev/null >>lancast.log 2>&1 &
fi
pid=$!
echo "$pid" > lancast.pid
sleep 1
if ! kill -0 "$pid" 2>/dev/null; then
  rm -f lancast.pid
  echo "LanCast 启动失败，请查看日志：$(pwd)/lancast.log" >&2
  exit 1
fi
echo "LanCast 已后台启动 (PID $pid)，关闭终端不影响运行"
echo "日志：$(pwd)/lancast.log    停止：bash stop.sh"
STARTEOF
    chmod +x "$INSTALL_PATH/start.sh"
}

# 解压 zip 安装包并把文件放到 INSTALL_PATH（兼容 zip 内再包一层 tar.gz，不删除 lancast.db）
install_package_files() {
    local archive="$1"
    local tmpdir bindir bin inner

    tmpdir=$(mktemp -d) || return 1
    if command -v unzip >/dev/null 2>&1; then
        if ! unzip -qo "$archive" -d "$tmpdir"; then
            rm -rf "$tmpdir"
            return 1
        fi
    else
        if ! python3 -m zipfile -e "$archive" "$tmpdir"; then
            rm -rf "$tmpdir"
            return 1
        fi
    fi

    # 兼容外层 zip 内再包一层 .tar.gz 的发布包
    inner=$(find "$tmpdir" -maxdepth 3 -type f -name '*.tar.gz' | head -n1)
    if [ -n "$inner" ]; then
        if ! tar -xzf "$inner" -C "$tmpdir"; then
            rm -rf "$tmpdir"
            return 1
        fi
        rm -f "$inner"
    fi

    bin=$(find "$tmpdir" -maxdepth 4 -type f -name 'lancast-server' | head -n1)
    if [ -z "$bin" ]; then
        echo -e "${RED_COLOR}安装包内未找到 lancast-server${RES}"
        rm -rf "$tmpdir"
        return 1
    fi
    bindir=$(dirname "$bin")

    if [ -f "$bindir/lancast-server.sha256" ] && command -v sha256sum >/dev/null 2>&1; then
        if ! (cd "$bindir" && sha256sum -c lancast-server.sha256 >/dev/null 2>&1); then
            echo -e "${RED_COLOR}安装包 SHA256 校验失败，可能下载损坏或被篡改${RES}"
            rm -rf "$tmpdir"
            return 1
        fi
        echo -e "${GREEN_COLOR}SHA256 校验通过${RES}"
    fi

    mkdir -p "$INSTALL_PATH" || { rm -rf "$tmpdir"; return 1; }
    cp -f "$bin" "$INSTALL_PATH/lancast-server" || { rm -rf "$tmpdir"; return 1; }
    chmod +x "$INSTALL_PATH/lancast-server"

    local f
    for f in README.md start.sh stop.sh; do
        if [ -f "$bindir/$f" ]; then
            cp -f "$bindir/$f" "$INSTALL_PATH/$f"
        fi
    done
    [ -f "$INSTALL_PATH/stop.sh" ] && chmod +x "$INSTALL_PATH/stop.sh"
    write_start_script

    rm -rf "$tmpdir"
    return 0
}

INSTALL() {
    local archive="/tmp/lancast-install-$$.zip"

    print_step "1/3 下载 LanCast 安装包"
    if ! fetch_package "$archive"; then
        rm -f "$archive"
        echo -e "${RED_COLOR}下载失败！请检查网络，或稍后重试${RES}"
        exit 1
    fi

    print_step "2/3 解压并安装程序文件"
    if ! install_package_files "$archive"; then
        rm -f "$archive"
        echo -e "${RED_COLOR}安装失败！${RES}"
        exit 1
    fi
    rm -f "$archive"
    echo -e "${GREEN_COLOR}程序文件安装完成${RES}"
}

# 写入关机/重启清理钩子：结束独立后台进程（systemd 服务由系统自动优雅停止）
SHUTDOWN_HOOK="/usr/lib/systemd/system-shutdown/lancast-stop"
write_shutdown_hook() {
    mkdir -p "$(dirname "$SHUTDOWN_HOOK")" 2>/dev/null || return 0
    cat >"$SHUTDOWN_HOOK" <<'HOOKEOF'
#!/bin/sh
# 关机或重启时清理 LanCast 独立后台进程，避免残留占用端口
svc="/etc/systemd/system/lancast.service"
dir="$(sed -n 's/^WorkingDirectory=//p' "$svc" 2>/dev/null | head -n1)"
[ -n "$dir" ] || dir="/opt/lancast"
pidfile="$dir/lancast.pid"
[ -f "$pidfile" ] || exit 0
pid="$(cat "$pidfile" 2>/dev/null || true)"
if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
  kill -TERM "$pid" 2>/dev/null || true
  i=0
  while [ "$i" -lt 12 ] && kill -0 "$pid" 2>/dev/null; do
    sleep 0.25
    i=$((i + 1))
  done
  kill -KILL "$pid" 2>/dev/null || true
fi
rm -f "$pidfile"
HOOKEOF
    chmod +x "$SHUTDOWN_HOOK" 2>/dev/null || true
}

# 开机自启状态
autostart_status() {
    if systemctl is-enabled --quiet "$SERVICE_NAME" 2>/dev/null; then
        echo "已开启"
    else
        echo "已关闭"
    fi
}

# 开启 / 关闭开机自启
SET_AUTOSTART() {
    local action="$1"
    require_root || return 1
    if [ ! -f "$SERVICE_FILE" ]; then
        echo -e "${RED_COLOR}错误：未找到 systemd 服务文件，请先执行安装${RES}"
        return 1
    fi
    systemctl "$action" "$SERVICE_NAME"
    if [ "$action" = "enable" ]; then
        systemctl is-active --quiet "$SERVICE_NAME" || systemctl start "$SERVICE_NAME"
        echo -e "${GREEN_COLOR}已开启开机自启；关机时系统会自动停止服务${RES}"
    else
        echo -e "${GREEN_COLOR}已关闭开机自启；当前运行不受影响，关机后不再自动启动${RES}"
    fi
}

INIT() {
    if [ ! -f "$INSTALL_PATH/lancast-server" ]; then
        echo -e "\r\n${RED_COLOR}出错了${RES}，当前系统未安装 LanCast\r\n"
        exit 1
    fi

    cat >"$SERVICE_FILE" <<EOF
[Unit]
Description=LanCast screen sharing service
Wants=network-online.target graphical.target
After=network-online.target graphical.target
Before=shutdown.target
Conflicts=shutdown.target

[Service]
Type=simple
User=${SERVICE_USER}
WorkingDirectory=${INSTALL_PATH}
Environment=DISPLAY=${DISPLAY_NUM}
Environment=XAUTHORITY=${XAUTHORITY_PATH}
ExecStart=${INSTALL_PATH}/lancast-server --port ${PORT}
Restart=always
RestartSec=3
KillMode=process
KillSignal=SIGTERM
TimeoutStopSec=10

[Install]
WantedBy=multi-user.target
EOF

    print_step "3/3 配置开机自启与关机自动停止"
    systemctl daemon-reload
    systemctl enable "$SERVICE_NAME" >/dev/null 2>&1
    write_shutdown_hook
    echo -e "${GREEN_COLOR}systemd 服务已写入：${SERVICE_FILE}${RES}"
    echo -e "${GREEN_COLOR}开机自启：已开启    关机自动停止：已启用${RES}"
    echo -e "${GREEN_COLOR}运行用户：${SERVICE_USER}，DISPLAY=${DISPLAY_NUM}，XAUTHORITY=${XAUTHORITY_PATH}${RES}"
}

INSTALL_CLI() {
    # 已经是从 /usr/local/bin/lancast 运行（例如在菜单里重新安装）：无需复制
    if [ "$0" = "$CLI_PATH" ] && [ -f "$CLI_PATH" ]; then
        chmod +x "$CLI_PATH" 2>/dev/null
        return 0
    fi

    mkdir -p "$(dirname "$CLI_PATH")" 2>/dev/null

    # 常规情况：安装脚本本身是本地文件，直接复制为 lancast 命令
    local src="$0"
    case "$(basename "$src")" in
        bash|sh|dash|zsh|-bash|-sh) src="" ;;
    esac
    if [ -n "$src" ] && [ -f "$src" ] && [ "$src" != "$CLI_PATH" ]; then
        if cp "$src" "$CLI_PATH" 2>/dev/null; then
            chmod +x "$CLI_PATH" 2>/dev/null
            return 0
        fi
    fi

    # 管道执行（curl ... | sudo bash）时没有本地脚本文件：从 Gitee / GitHub 下载管理脚本
    local url
    for url in \
        "https://gitee.com/kaysarsoft/LanCast/raw/master/install.sh" \
        "${GH_PROXY}https://raw.githubusercontent.com/kaysarsoft/LanCast/master/install.sh" \
        "https://raw.githubusercontent.com/kaysarsoft/LanCast/master/install.sh"; do
        if curl -fsSL --connect-timeout 15 --max-time 60 -o "${CLI_PATH}.tmp" "$url" 2>/dev/null \
            && [ -s "${CLI_PATH}.tmp" ] && head -n1 "${CLI_PATH}.tmp" | grep -q 'bash'; then
            if mv -f "${CLI_PATH}.tmp" "$CLI_PATH"; then
                chmod +x "$CLI_PATH" 2>/dev/null
                return 0
            fi
        fi
        rm -f "${CLI_PATH}.tmp"
    done
    return 1
}

# 获取本机局域网 IP
get_local_ip() {
    local ip_addr
    ip_addr=$(hostname -I 2>/dev/null | awk '{print $1}')
    if [ -z "$ip_addr" ] && command -v ip >/dev/null 2>&1; then
        ip_addr=$(ip route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src") print $(i+1)}')
    fi
    [ -z "$ip_addr" ] && ip_addr="127.0.0.1"
    echo "$ip_addr"
}

SUCCESS() {
    clear
    print_banner
    print_line() {
        local text="$1"
        local width=50 w pad
        w=$(display_width "$text")
        pad=$((width - w))
        [ "$pad" -lt 0 ] && pad=0
        printf "│ %s%*s │\n" "$text" "$pad" ""
    }

    LOCAL_IP=$(get_local_ip)
    VERSION=$("$INSTALL_PATH/lancast-server" --version 2>/dev/null | head -n1)

    echo -e "${GREEN_COLOR}┌────────────────────────────────────────────────────┐${RES}"
    print_line "${GREEN_COLOR}LanCast 安装成功！${RES}"
    print_line ""
    print_line "访问地址（同一局域网内设备）："
    print_line "  观看页：http://${LOCAL_IP}:${PORT}/"
    print_line "  后台：  http://${LOCAL_IP}:${PORT}/admin"
    print_line ""
    print_line "后台账号：admin"
    print_line "初始密码：kaysar123（请登录后立即修改）"
    print_line ""
    print_line "程序目录：$INSTALL_PATH"
    print_line "数据文件：$INSTALL_PATH/lancast.db"
    [ -n "$VERSION" ] && print_line "版本：$VERSION"
    echo -e "${GREEN_COLOR}└────────────────────────────────────────────────────┘${RES}"

    if ! INSTALL_CLI; then
        echo -e "${YELLOW_COLOR}警告：命令行快捷方式安装失败，不影响 LanCast 的使用${RES}"
    fi

    echo -e "\n${GREEN_COLOR}启动服务中...${RES}"
    systemctl restart "$SERVICE_NAME"
    sleep 2
    if systemctl is-active --quiet "$SERVICE_NAME"; then
        echo -e "${GREEN_COLOR}LanCast 服务已启动${RES}"
    else
        echo -e "${YELLOW_COLOR}systemd 服务未能启动，尝试以独立后台进程启动...${RES}"
        export DISPLAY="$DISPLAY_NUM" XAUTHORITY="$XAUTHORITY_PATH"
        if bash "$INSTALL_PATH/start.sh"; then
            echo -e "${YELLOW_COLOR}如需排查 systemd 问题：journalctl -u ${SERVICE_NAME} -n 30 --no-pager${RES}"
        else
            echo -e "${RED_COLOR}启动失败，请查看日志：journalctl -u ${SERVICE_NAME} -n 30 --no-pager${RES}"
        fi
    fi

    echo -e "管理：在任意目录输入 ${GREEN_COLOR}lancast${RES} 打开管理菜单；写操作请用 ${GREEN_COLOR}sudo lancast${RES}"
    echo -e "${GREEN_COLOR}服务已设为开机自启、后台常驻，关闭终端不中断访问；关机时自动优雅停止。${RES}"
    echo -e "${YELLOW_COLOR}提示：服务以用户 ${SERVICE_USER} 运行（抓屏需要 X11 桌面会话，DISPLAY=${DISPLAY_NUM}）。${RES}"
    echo -e "${YELLOW_COLOR}      若抓屏失败，请确认桌面已以该用户登录 X11 会话，或用 LANCAST_USER=<桌面用户名> 重新安装。${RES}"
    echo -e "${YELLOW_COLOR}      如果端口无法访问，请检查防火墙是否放行 TCP ${PORT}（如 sudo ufw allow ${PORT}/tcp）。${RES}"
    echo -e "${CYAN_COLOR}由 kaysar 开发 · https://kaysar.top${RES}"
    echo
    exit 0
}

UPDATE() {
    if [ ! -f "$INSTALL_PATH/lancast-server" ]; then
        echo -e "\r\n${RED_COLOR}出错了${RES}，当前系统未安装 LanCast\r\n"
        exit 1
    fi

    local archive="/tmp/lancast-update-$$.zip"
    print_step "1/3 停止 LanCast 服务"
    systemctl stop "$SERVICE_NAME" >/dev/null 2>&1

    print_step "2/3 下载最新安装包"
    if ! fetch_package "$archive"; then
        rm -f "$archive"
        echo -e "${RED_COLOR}下载失败，正在恢复原服务...${RES}"
        systemctl start "$SERVICE_NAME" >/dev/null 2>&1
        exit 1
    fi

    print_step "3/3 安装更新并重启服务"
    if ! install_package_files "$archive"; then
        rm -f "$archive"
        echo -e "${RED_COLOR}更新失败，正在恢复原服务...${RES}"
        systemctl start "$SERVICE_NAME" >/dev/null 2>&1
        exit 1
    fi
    rm -f "$archive"

    # 保留原 service 配置，仅重启服务
    systemctl daemon-reload
    systemctl restart "$SERVICE_NAME"
    sleep 2
    echo -e "${GREEN_COLOR}LanCast 更新完成，当前版本：$("$INSTALL_PATH/lancast-server" --version 2>/dev/null | head -n1)${RES}"
    echo -e "${GREEN_COLOR}数据文件已保留：${INSTALL_PATH}/lancast.db${RES}"
    exit 0
}

UNINSTALL() {
    if [ ! -f "$INSTALL_PATH/lancast-server" ] && [ ! -f "$SERVICE_FILE" ]; then
        echo -e "\r\n${RED_COLOR}出错了${RES}，当前系统未安装 LanCast\r\n"
        exit 1
    fi

    echo -e "${YELLOW_COLOR}即将卸载 LanCast：${RES}"
    echo -e "  停止并禁用服务：${SERVICE_NAME}"
    echo -e "  删除服务文件：${SERVICE_FILE}"
    echo -e "  删除关机清理钩子：${SHUTDOWN_HOOK}"
    echo -e "  删除安装目录：${INSTALL_PATH}（包含 lancast.db，全部配置和日志都会丢失）"
    echo -e "  删除命令：${CLI_PATH}"
    read -r -p "是否确认卸载？[y/N]: " choice || true

    case "$choice" in
        y|Y|yes|YES)
            systemctl stop "$SERVICE_NAME" >/dev/null 2>&1
            systemctl disable "$SERVICE_NAME" >/dev/null 2>&1
            rm -f "$SERVICE_FILE" "$SHUTDOWN_HOOK"
            systemctl daemon-reload
            rm -rf "$INSTALL_PATH"
            rm -f "$CLI_PATH"
            echo -e "${GREEN_COLOR}LanCast 已卸载${RES}"
            exit 0
            ;;
        *)
            echo -e "${YELLOW_COLOR}已取消卸载${RES}"
            exit 0
            ;;
    esac
}

RESET_PASSWORD() {
    if [ ! -f "$INSTALL_PATH/lancast-server" ]; then
        echo -e "\r\n${RED_COLOR}出错了${RES}，当前系统未安装 LanCast\r\n"
        exit 1
    fi

    echo -e "${YELLOW_COLOR}重置后台密码会删除 ${INSTALL_PATH}/lancast.db（以及 -wal / -shm），${RES}"
    echo -e "${YELLOW_COLOR}所有设置会恢复默认，后台账号恢复为 admin / kaysar123。${RES}"
    read -r -p "是否确认重置？[y/N]: " choice || true

    case "$choice" in
        y|Y|yes|YES)
            systemctl stop "$SERVICE_NAME" >/dev/null 2>&1
            rm -f "$INSTALL_PATH/lancast.db" "$INSTALL_PATH/lancast.db-wal" "$INSTALL_PATH/lancast.db-shm"
            systemctl start "$SERVICE_NAME" >/dev/null 2>&1
            echo -e "${GREEN_COLOR}已重置，后台账号：admin，密码：kaysar123${RES}"
            exit 0
            ;;
        *)
            echo -e "${YELLOW_COLOR}已取消重置${RES}"
            exit 0
            ;;
    esac
}

check_installed() {
    if [ ! -f "$INSTALL_PATH/lancast-server" ]; then
        echo -e "\r\n${RED_COLOR}错误：系统未安装 LanCast，请先安装！${RES}\r\n"
        return 1
    fi
    return 0
}

SHOW_MENU() {
    INSTALL_PATH=$(GET_INSTALLED_PATH)

    print_banner
    echo
    if [ "$(id -u)" != "0" ]; then
        echo -e "${YELLOW_COLOR}提示：当前不是 root 用户，可查看菜单和状态；执行安装/更新/卸载/启停/重置密码请用 ${GREEN_COLOR}sudo lancast${RES}"
        echo
    fi
    echo -e "${GREEN_COLOR}1、安装 LanCast${RES}"
    echo -e "${GREEN_COLOR}2、更新 LanCast${RES}"
    echo -e "${GREEN_COLOR}3、卸载 LanCast${RES}"
    echo -e "${GREEN_COLOR}-------------------${RES}"
    echo -e "${GREEN_COLOR}4、查看状态${RES}"
    echo -e "${GREEN_COLOR}5、重置后台密码${RES}"
    echo -e "${GREEN_COLOR}-------------------${RES}"
    echo -e "${GREEN_COLOR}6、启动 LanCast${RES}"
    echo -e "${GREEN_COLOR}7、停止 LanCast${RES}"
    echo -e "${GREEN_COLOR}8、重启 LanCast${RES}"
    echo -e "${GREEN_COLOR}9、开启开机自启${RES}"
    echo -e "${GREEN_COLOR}10、关闭开机自启${RES}"
    echo -e "${GREEN_COLOR}-------------------${RES}"
    echo -e "${GREEN_COLOR}0、退出脚本${RES}"
    echo
    echo -e "当前开机自启：$(autostart_status)    关机自动停止：已启用"
    echo
    read -r -p "请输入选项 [0-10]: " choice || true

    case "$choice" in
        1)
            require_root || return 1
            INSTALL_PATH='/opt/lancast'
            CHECK
            INSTALL
            INIT
            SUCCESS
            return 0
            ;;
        2)
            require_root || return 1
            UPDATE
            exit 0
            ;;
        3)
            require_root || return 1
            UNINSTALL
            exit 0
            ;;
        4)
            check_installed || return 1
            if systemctl is-active --quiet "$SERVICE_NAME"; then
                echo -e "${GREEN_COLOR}LanCast 当前状态为：运行中${RES}"
            else
                echo -e "${RED_COLOR}LanCast 当前状态为：停止${RES}"
            fi
            echo -e "版本：$("$INSTALL_PATH/lancast-server" --version 2>/dev/null | head -n1)"
            echo -e "开机自启：$(autostart_status)    关机自动停止：已启用"
            echo -e "观看页：http://$(get_local_ip):${PORT}/    后台：http://$(get_local_ip):${PORT}/admin"
            return 0
            ;;
        5)
            require_root || return 1
            RESET_PASSWORD
            return 0
            ;;
        6)
            require_root || return 1
            check_installed || return 1
            systemctl start "$SERVICE_NAME"
            echo -e "${GREEN_COLOR}LanCast 已启动${RES}"
            return 0
            ;;
        7)
            require_root || return 1
            check_installed || return 1
            systemctl stop "$SERVICE_NAME"
            echo -e "${GREEN_COLOR}LanCast 已停止${RES}"
            return 0
            ;;
        8)
            require_root || return 1
            check_installed || return 1
            systemctl restart "$SERVICE_NAME"
            echo -e "${GREEN_COLOR}LanCast 已重启${RES}"
            return 0
            ;;
        9)
            check_installed || return 1
            SET_AUTOSTART enable
            return 0
            ;;
        10)
            check_installed || return 1
            SET_AUTOSTART disable
            return 0
            ;;
        0)
            exit 0
            ;;
        *)
            echo -e "${RED_COLOR}无效的选项${RES}"
            return 1
            ;;
    esac
}

# 主流程
if [ $# -eq 0 ]; then
    if [ -t 0 ]; then
        while true; do
            clear
            SHOW_MENU
            echo
            if [ $? -eq 0 ]; then
                sleep 3
            else
                sleep 5
            fi
        done
    elif [ "$(basename "$0")" = "lancast" ]; then
        # 已安装的 lancast 命令在无终端环境被调用：只打印帮助，避免误触发重新安装
        print_usage
        exit 0
    else
        # 非交互（如 curl ... | bash）默认直接安装
        INSTALL_PATH='/opt/lancast'
        CHECK
        INSTALL
        INIT
        SUCCESS
    fi
elif [ "$1" = "install" ]; then
    CHECK
    INSTALL
    INIT
    SUCCESS
elif [ "$1" = "update" ]; then
    if [ $# -gt 1 ]; then
        echo -e "${RED_COLOR}错误：update 命令不需要指定路径${RES}"
        echo -e "正确用法: $0 update"
        exit 1
    fi
    UPDATE
elif [ "$1" = "uninstall" ]; then
    if [ $# -gt 1 ]; then
        echo -e "${RED_COLOR}错误：uninstall 命令不需要指定路径${RES}"
        echo -e "正确用法: $0 uninstall"
        exit 1
    fi
    UNINSTALL
elif [ "$1" = "start" ] || [ "$1" = "stop" ] || [ "$1" = "restart" ]; then
    check_installed || exit 1
    systemctl "$1" "$SERVICE_NAME"
    echo -e "${GREEN_COLOR}LanCast 已执行 ${1}${RES}"
elif [ "$1" = "status" ]; then
    check_installed || exit 1
    if systemctl is-active --quiet "$SERVICE_NAME"; then
        echo -e "${GREEN_COLOR}LanCast 当前状态为：运行中${RES}"
    else
        echo -e "${RED_COLOR}LanCast 当前状态为：停止${RES}"
    fi
    echo -e "版本：$("$INSTALL_PATH/lancast-server" --version 2>/dev/null | head -n1)"
    echo -e "开机自启：$(autostart_status)    关机自动停止：已启用"
    echo -e "扩展状态："
    systemctl status "$SERVICE_NAME" --no-pager -l 2>/dev/null | head -n 12
elif [ "$1" = "enable" ] || [ "$1" = "disable" ]; then
    check_installed || exit 1
    SET_AUTOSTART "$1" || exit 1
elif [ "$1" = "reset-password" ]; then
    RESET_PASSWORD
elif [ "$1" = "logs" ]; then
    journalctl -u "$SERVICE_NAME" -n 50 --no-pager
else
    echo -e "${RED_COLOR}错误的命令：$1${RES}"
    echo -e "用法: $0 [install [安装路径] | update | uninstall | start | stop | restart | enable | disable | status | reset-password | logs]"
    exit 1
fi

# ============================================================
#  LanCast 局域网屏幕共享 · 安装与管理脚本
#  由 kaysar 开发 · https://kaysar.top
# ============================================================
