#!/usr/bin/env python3
"""Pre-open TUN interface and exec into mihomo with inherited FD 3 (0 extra resident process)."""
import fcntl
import os
import struct
import subprocess
import sys


def main():
    if len(sys.argv) < 7:
        raise SystemExit('Usage: vpn-launch.py <bin> <workdir> <config> <tun-dev> <tun-cidr> <mtu>')
    bin_path, workdir, cfg_path, tun_dev, tun_cidr, mtu = sys.argv[1:7]
    if not tun_dev or len(tun_dev) > 15 or not tun_dev.isascii():
        raise SystemExit('Invalid TUN device name')
    mtu_val = int(mtu)
    if mtu_val < 1280 or mtu_val > 1500:
        raise SystemExit('Invalid TUN MTU')

    TUNSETIFF = 0x400454ca
    IFF_TUN = 0x0001
    IFF_NO_PI = 0x1000
    fd = os.open('/dev/net/tun', os.O_RDWR | os.O_NONBLOCK)
    ifr = struct.pack('16sH22s', tun_dev.encode('ascii'), IFF_TUN | IFF_NO_PI, b'')
    fcntl.ioctl(fd, TUNSETIFF, ifr)

    subprocess.check_call(['/usr/sbin/ip', 'addr', 'replace', tun_cidr, 'dev', tun_dev])
    subprocess.check_call(['/usr/sbin/ip', 'link', 'set', tun_dev, 'mtu', str(mtu_val), 'up'])

    if fd != 3:
        os.dup2(fd, 3)
        os.close(fd)
    os.set_inheritable(3, True)

    env = {
        'PATH': '/usr/sbin:/usr/bin:/sbin:/bin',
        'HOME': workdir,
        'GOMEMLIMIT': os.environ.get('GOMEMLIMIT', '28MiB'),
        'GOGC': os.environ.get('GOGC', '50'),
    }
    os.execvpe(bin_path, [bin_path, '-d', workdir, '-f', cfg_path], env)


if __name__ == '__main__':
    main()
