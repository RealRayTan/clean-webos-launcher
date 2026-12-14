"""Store local LAN Plex Media Server credentials on the paired TV without putting them in the repo."""
import argparse
import getpass
import json
import re
import shlex
import subprocess
from pathlib import Path
from urllib.parse import urlparse
from tv_control import ssh_args, ssh_target


def is_private_lan(host):
    host = (host or '').lower()
    if host in ('localhost', '127.0.0.1') or host.endswith('.local'):
        return True
    m = re.fullmatch(r'(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})', host)
    if not m:
        return False
    a, b, c, d = (int(x) for x in m.groups())
    if max(a, b, c, d) > 255:
        return False
    return a == 10 or (a == 192 and b == 168) or (a == 172 and 16 <= b <= 31)


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--url', required=True, help='LAN Plex URL, e.g. http://192.168.5.100:32400')
parser.add_argument('--token-file', type=Path, help='Private file containing X-Plex-Token (or JSON with token field)')
parser.add_argument('--clear', action='store_true', help='Remove Plex configuration from TV')
args = parser.parse_args()

if args.clear:
    result = subprocess.run(ssh_args() + [ssh_target(), 'rm -f /var/lib/lg-c5-home/plex.json'], capture_output=True, timeout=15)
    if result.returncode:
        raise SystemExit('Could not clear TV Plex configuration')
    print(json.dumps({'configured': False}))
    raise SystemExit(0)

parsed = urlparse(args.url.strip())
if parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.username or parsed.password:
    parser.error('Provide a valid http(s)://LAN-IP:32400 URL without embedded credentials')
if not is_private_lan(parsed.hostname):
    parser.error('Plex URL must point to a private LAN IP or .local host')

if args.token_file:
    raw = args.token_file.expanduser().read_text(encoding='utf-8').strip()
    try:
        data = json.loads(raw)
        token = data.get('token', '') if isinstance(data, dict) else str(data)
    except json.JSONDecodeError:
        token = raw
else:
    token = getpass.getpass('X-Plex-Token: ').strip()

if not token or len(token) > 512 or any(ch.isspace() for ch in token):
    parser.error('Invalid X-Plex-Token')

origin = f'{parsed.scheme}://{parsed.netloc}'
payload = {'url': origin, 'token': token}

code = r'''const fs=require('fs');let raw='';process.stdin.on('data',x=>raw+=x);process.stdin.on('end',()=>{
 const value=JSON.parse(raw),folder='/var/lib/lg-c5-home',file=folder+'/plex.json';
 fs.mkdirSync(folder,{recursive:true});
 fs.writeFileSync(file+'.tmp',JSON.stringify(value),{mode:0o600});
 fs.chmodSync(file+'.tmp',0o600);
 fs.renameSync(file+'.tmp',file);
 process.stdout.write(JSON.stringify({configured:true,url:value.url}));
});'''

result = subprocess.run(
    ssh_args() + [ssh_target(), 'node -e ' + shlex.quote(code)],
    input=json.dumps(payload).encode('utf-8'),
    capture_output=True,
    timeout=15,
)
if result.returncode:
    raise SystemExit('Could not save TV Plex configuration; the token was not logged')
print(result.stdout.decode('utf-8'))
