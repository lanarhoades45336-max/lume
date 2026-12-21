#!/usr/bin/env python3
"""Kill the process listening on a TCP port by walking /proc (no psutil needed)."""
import os
import sys


def listener_inodes(port: int) -> set[str]:
    inodes: set[str] = set()
    for table in ("/proc/net/tcp", "/proc/net/tcp6"):
        try:
            with open(table) as handle:
                next(handle)
                for line in handle:
                    fields = line.split()
                    local, state, inode = fields[1], fields[3], fields[9]
                    if state != "0A":  # LISTEN
                        continue
                    if int(local.rsplit(":", 1)[1], 16) == port:
                        inodes.add(inode)
        except FileNotFoundError:
            continue
    return inodes


def pids_for(inodes: set[str]) -> set[int]:
    found: set[int] = set()
    for pid in filter(str.isdigit, os.listdir("/proc")):
        fd_dir = f"/proc/{pid}/fd"
        try:
            for fd in os.listdir(fd_dir):
                link = os.readlink(f"{fd_dir}/{fd}")
                if link.startswith("socket:[") and link[8:-1] in inodes:
                    found.add(int(pid))
                    break
        except (FileNotFoundError, PermissionError, ProcessLookupError):
            continue
    return found


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: kill-port.py <port>", file=sys.stderr)
        return 2
    port = int(sys.argv[1])
    inodes = listener_inodes(port)
    pids = pids_for(inodes) if inodes else set()
    if not pids:
        print(f"no listener on :{port}")
        return 0
    for pid in pids:
        try:
            os.kill(pid, 15)
            print(f"killed pid {pid} on :{port}")
        except ProcessLookupError:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
