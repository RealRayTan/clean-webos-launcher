#!/usr/bin/env python3
"""Deploy pinned 64-bit Mihomo binary and push lean TV YAML config from laptop to rooted LG webOS TV."""
from pathlib import Path
import argparse
import gzip
import hashlib
import os
import shlex
import shutil
import subprocess
import sys
import tempfile
import urllib.request

from tv_control import ROOT, call, remote, ssh_args, ssh_target

LOCK_FILE = ROOT / 'service/native/MIHOMO-SOURCE-LOCK.txt'
REMOTE_BIN_DIR = '/media/developer/tvhome-vpn/bin'
REMOTE_CACHE_DIR = '/media/developer/tvhome-vpn/cache'
REMOTE_BIN = REMOTE_BIN_DIR + '/mihomo'
REMOTE_STATE_DIR = '/var/lib/lg-c5-home/vpn'
REMOTE_CONFIG = REMOTE_STATE_DIR + '/config.yaml'


def parse_lock():
    data = {}
    for line in LOCK_FILE.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        k, v = line.split('=', 1)
        data[k.strip()] = v.strip()
    return data


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def scp_file(local_path: Path, remote_path: str):
    args = ssh_args()
    args[0] = 'scp'
    cmd = args[:1] + ['-O'] + args[1:] + [str(local_path), ssh_target() + ':' + remote_path]
    subprocess.run(cmd, check=True)


def checked_remote(command: str, timeout: int = 25):
    res = remote(command, timeout=timeout)
    if res.returncode != 0:
        raise RuntimeError(res.stderr.decode(errors='replace') + res.stdout.decode(errors='replace'))
    return res.stdout.decode(errors='replace')


def prepare_binary(lock: dict, cache_dir: Path) -> Path:
    cache_dir.mkdir(parents=True, exist_ok=True)
    bin_path = cache_dir / f"mihomo-linux-arm64-{lock['version']}"
    if bin_path.is_file() and sha256_file(bin_path) == lock['bin_sha256']:
        print(f"Using verified cached binary: {bin_path}")
        return bin_path

    gz_path = cache_dir / lock['asset']
    if not gz_path.is_file() or sha256_file(gz_path) != lock['gz_sha256']:
        print(f"Downloading {lock['asset']} from official release...")
        urllib.request.urlretrieve(lock['url'], gz_path)
    actual_gz = sha256_file(gz_path)
    if actual_gz != lock['gz_sha256']:
        raise SystemExit(f"SHA256 mismatch for {gz_path}: got {actual_gz}")

    with gzip.open(gz_path, 'rb') as src, bin_path.open('wb') as dst:
        shutil.copyfileobj(src, dst)
    bin_path.chmod(0o755)
    actual_bin = sha256_file(bin_path)
    if actual_bin != lock['bin_sha256']:
        bin_path.unlink(missing_ok=True)
        raise SystemExit(f"SHA256 mismatch for unpacked binary: got {actual_bin}")
    print(f"Verified Mihomo {lock['version']} (sha256={actual_bin[:16]}...)")
    return bin_path


def deploy_binary(bin_path: Path, lock: dict):
    checked_remote(
        f"mkdir -p {REMOTE_BIN_DIR} {REMOTE_CACHE_DIR} {REMOTE_STATE_DIR} "
        f"&& chmod 700 {REMOTE_BIN_DIR} {REMOTE_CACHE_DIR} {REMOTE_STATE_DIR}"
    )
    existing = remote(f"sha256sum {REMOTE_BIN} 2>/dev/null | awk '{{print $1}}'")
    if existing.returncode == 0 and existing.stdout.decode().strip() == lock['bin_sha256']:
        print("TV already has exact pinned Mihomo binary; skipping upload.")
        return

    print("Uploading pinned Mihomo arm64 binary to TV flash...")
    scp_file(bin_path, REMOTE_BIN + '.tmp')
    checked_remote(
        f"chmod 700 {REMOTE_BIN}.tmp "
        f"&& [ \"$(sha256sum {REMOTE_BIN}.tmp | awk '{{print $1}}')\" = \"{lock['bin_sha256']}\" ] "
        f"&& mv -f {REMOTE_BIN}.tmp {REMOTE_BIN} "
        f"&& {REMOTE_BIN} -v",
        timeout=30,
    )
    print("Installed and verified Mihomo binary on TV.")


def resolve_config_path(args) -> Path:
    if args.config:
        cfg = Path(args.config).expanduser().resolve()
        if not cfg.is_file():
            raise SystemExit(f"Config file not found: {cfg}")
        return cfg

    edge_repo = Path(args.edge_routing).expanduser().resolve()
    gen_script = edge_repo / 'scripts/generate_local_config.py'
    if not gen_script.is_file():
        raise SystemExit(f"Cannot find edge-routing generator at {gen_script}; pass --config explicitly")
    print(f"Generating lean TV profile via {gen_script} --tv ...")
    subprocess.run([sys.executable, str(gen_script), '--tv'], cwd=str(edge_repo), check=True)
    cfg = edge_repo / 'clients/tv.local.yaml'
    if not cfg.is_file():
        raise SystemExit(f"Expected generated file missing: {cfg}")
    return cfg


def push_config(cfg_path: Path, reload_running: bool):
    checked_remote(f"mkdir -p {REMOTE_STATE_DIR} {REMOTE_CACHE_DIR} && chmod 700 {REMOTE_STATE_DIR}")
    tmp_remote = REMOTE_CONFIG + '.tmp'
    print("Uploading TV Mihomo config to TV (0600)...")
    scp_file(cfg_path, tmp_remote)
    # Validate with mihomo -t BEFORE replacing live config
    checked_remote(
        f"chmod 600 {tmp_remote} "
        f"&& {REMOTE_BIN} -t -d {REMOTE_CACHE_DIR} -f {tmp_remote} "
        f"&& mv -f {tmp_remote} {REMOTE_CONFIG}",
        timeout=30,
    )
    print("Validated and atomically installed TV config.")

    if reload_running:
        try:
            res = call('luna://com.gathin.tvhome.service/vpnReload', {}, timeout=15, app_id='com.gathin.tvhome')
            print("Live service reload result:", res.get('reloaded'))
        except Exception as exc:
            print("Note: live vpnReload skipped or inactive:", exc)


def main():
    parser = argparse.ArgumentParser(description='Deploy pinned Mihomo arm64 binary and/or push TV config to LG webOS TV.')
    parser.add_argument('--edge-routing', default=str(ROOT.parent / 'edge-routing'),
                        help='Path to edge-routing repo for auto-generating clients/tv.local.yaml')
    parser.add_argument('--config', default='', help='Explicit local TV YAML config path to push')
    parser.add_argument('--binary-only', action='store_true', help='Only install/verify Mihomo binary on TV')
    parser.add_argument('--config-only', action='store_true', help='Only generate and push TV YAML config')
    parser.add_argument('--no-reload', action='store_true', help='Do not trigger live vpnReload after pushing config')
    parser.add_argument('--cache-dir', default=str(Path(tempfile.gettempdir()) / 'tvhome-mihomo-cache'),
                        help='Local cache directory for downloaded Mihomo archive/binary')
    args = parser.parse_args()

    lock = parse_lock()
    if not args.config_only:
        bin_path = prepare_binary(lock, Path(args.cache_dir))
        deploy_binary(bin_path, lock)

    if not args.binary_only:
        cfg_path = resolve_config_path(args)
        push_config(cfg_path, reload_running=not args.no_reload)


if __name__ == '__main__':
    main()
