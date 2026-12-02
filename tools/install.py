"""Install the prepared release on an already rooted TV. Does not obtain root."""
import json
import shlex
import subprocess
import time
from desktop_mode import LEGACY_CLEANUP_CMD, enable_helper, stop_helper
from tv_control import ROOT, call, remote, ssh_args, ssh_target

version = json.loads((ROOT / 'app/appinfo.json').read_text())['version']
package = ROOT / ('build/com.gathin.tvhome_' + version + '_all.ipk')
if not package.is_file():
    raise SystemExit('Run scripts/build.sh first')


def checked(command, timeout=20):
    result = remote(command, timeout=timeout)
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors='replace'))
    return result


try:
    call('luna://com.gathin.tvhome.service/closeApp',
         {'id': 'com.webos.app.screensaver'}, timeout=3)
except (RuntimeError, subprocess.TimeoutExpired, TimeoutError, KeyError, ValueError):
    pass

stop_helper()
checked(LEGACY_CLEANUP_CMD)

scp = ssh_args()
scp[0] = 'scp'
subprocess.run(scp[:1] + ['-O'] + scp[1:] + [str(package), ssh_target() + ':/tmp/clean-webos-launcher.ipk'], check=True)
payload = {'id': 'com.ares.defaultName', 'ipkUrl': '/tmp/clean-webos-launcher.ipk', 'subscribe': True}
command = 'luna-send -i -f luna://com.webos.appInstallService/dev/install ' + shlex.quote(json.dumps(payload))
process = subprocess.Popen(ssh_args() + ['-tt', ssh_target(), command], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
try:
    output, error = process.communicate(timeout=30)
except subprocess.TimeoutExpired:
    process.terminate()
    output, error = process.communicate(timeout=5)
if b'"state": "installed"' not in output:
    raise RuntimeError((output + error).decode(errors='replace'))
appinfo = remote('cat /media/developer/apps/usr/palm/applications/com.gathin.tvhome/appinfo.json')
if appinfo.returncode or ('"version": "' + version + '"').encode() not in appinfo.stdout:
    raise RuntimeError('Installed app version does not match ' + version)

checked('/media/developer/apps/usr/palm/services/org.webosbrew.hbchannel.service/elevate-service com.gathin.tvhome.service')

# Sync any existing localStorage state to the shared service state file on upgrade.
try:
    call('luna://com.webos.applicationManager/launch', {'id': 'com.gathin.tvhome'}, timeout=8)
    time.sleep(2)
except (RuntimeError, subprocess.TimeoutExpired, TimeoutError) as error:
    print('State sync launch unavailable:', error)

enable_helper()
print('Installed helper-home (native lginput2 hook) with stock Home intact. Verify short Home, hold Home, and Back from an app on your TV.')
