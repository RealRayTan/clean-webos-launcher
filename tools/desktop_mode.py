"""Enable/disable helper-home mode (native lginput2 hook); stock Home stays intact."""
import subprocess
import sys
from tv_control import call, remote

SVC = '/media/developer/apps/usr/palm/services/com.gathin.tvhome.service'
SRC = '/media/developer/apps/usr/palm/applications/com.gathin.tvhome'
HOME_DST = '/usr/palm/applications/com.webos.app.home'
SCREENSAVER_DST = '/usr/palm/applications/com.webos.app.screensaver'
STATE = '/var/lib/lg-c5-home'
INIT_D = '/var/lib/webosbrew/init.d'
KEYBINDS = '/home/root/.config/lginputhook/keybinds.json'

LEGACY_CLEANUP_CMD = (
    f'LEGACY_MOUNTED=0; '
    f'if grep -qE " ({HOME_DST}|{SCREENSAVER_DST}) " /proc/mounts; then LEGACY_MOUNTED=1; fi; '
    f'rm -f {INIT_D}/40-gathin-as-home {INIT_D}/41-gathin-screensaver; '
    f'rm -rf {STATE}/system-home {STATE}/screensaver /tmp/gathin-home-as-home; '
    f'umount -l {HOME_DST} 2>/dev/null || true; '
    f'umount -l {SCREENSAVER_DST} 2>/dev/null || true; '
    f'umount -l {SRC}/appinfo.json 2>/dev/null || true; '
    'if [ "$LEGACY_MOUNTED" = "1" ]; then systemctl restart sam || true; fi'
)


def _keybinds_cmd(enable_home: bool) -> str:
    action = (
        'config["773"]={"action":"timed_ignore"};'
        if enable_home
        else 'delete config["773"];'
    )
    return (
        'mkdir -p /home/root/.config/lginputhook; '
        f'if [ ! -f {STATE}/keybinds.before.json ] && [ -f {KEYBINDS} ]; then '
        f'cp {KEYBINDS} {STATE}/keybinds.before.json; fi; '
        f'node -e \'var fs=require("fs"),f="{KEYBINDS}",config={{}}; '
        'try{config=JSON.parse(fs.readFileSync(f,"utf8"))}catch(e){} '
        f'{action} fs.writeFileSync(f,JSON.stringify(config,null,2));\''
    )


def stop_helper() -> None:
    try:
        status = call('luna://com.gathin.tvhome.service/status', timeout=3)
        pid = int(status['pid'])
        result = remote(
            f'if [ "$(readlink /proc/{pid}/cwd)" = {SVC} ]; then '
            f'kill {pid}; i=0; while kill -0 {pid} 2>/dev/null && [ $i -lt 20 ]; do sleep 0.1; i=$((i+1)); done; fi'
        )
        if result.returncode:
            print('Helper stop warning:', result.stderr.decode())
    except (RuntimeError, subprocess.TimeoutExpired, TimeoutError, KeyError, ValueError) as error:
        print('Helper status unavailable:', error)


def disable_helper() -> None:
    try:
        call('luna://com.gathin.tvhome.service/closeApp',
             {'id': 'com.webos.app.screensaver'}, timeout=3)
    except Exception:
        pass
    command = (
        f'mkdir -p {STATE}; touch {STATE}/disabled; '
        f'rm -f {STATE}/native-enabled /tmp/homeback-remote-ipc/lease '
        f'{INIT_D}/60-lg-c5-home {INIT_D}/42-gathin-optimize; '
        + _keybinds_cmd(enable_home=False) + '; '
        + LEGACY_CLEANUP_CMD + '; '
        f'if [ -f {SVC}/optimize.sh ]; then sh {SVC}/optimize.sh off 2>/dev/null || true; fi'
    )
    result = remote(command)
    if result.returncode:
        raise RuntimeError(result.stderr.decode())
    stop_helper()
    try:
        print(call('luna://com.webos.applicationManager/launch', {'id': 'com.webos.app.home'}))
    except (RuntimeError, subprocess.TimeoutExpired, TimeoutError) as error:
        print('Desktop disabled; stock Home launch unavailable:', error)
    print('Helper home disabled. Stock Home and all installed apps are intact.')


def enable_helper() -> None:
    stop_helper()
    command = (
        f'mkdir -p {STATE} {INIT_D}; '
        f'rm -f {STATE}/disabled; '
        f'touch {STATE}/native-enabled; '
        + _keybinds_cmd(enable_home=True) + '; '
        + LEGACY_CLEANUP_CMD + '; '
        f'ln -sf {SVC}/optimize.sh {INIT_D}/42-gathin-optimize; '
        f'ln -sf {SVC}/autostart.sh {INIT_D}/60-lg-c5-home; '
        f'sh {SVC}/optimize.sh on; '
        f'sh {SVC}/autostart.sh'
    )
    result = remote(command)
    if result.returncode:
        raise RuntimeError(result.stderr.decode())
    print('Helper home enabled (native lginput2 hook).')


if __name__ == '__main__':
    if sys.argv[1:] == ['off']:
        disable_helper()
    elif sys.argv[1:] == ['on']:
        enable_helper()
    else:
        raise SystemExit('Usage: python3 desktop_mode.py off|on')
