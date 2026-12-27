#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 24.04 server, from the repo checkout:
#   sudo bash infra/scripts/server-setup.sh
# Safe to run again: each step skips what is already done.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root: sudo bash infra/scripts/server-setup.sh" >&2
  exit 1
fi
repo=$(cd "$(dirname "$0")/../.." && pwd)

# Docker Engine and the Compose plugin, from Docker's own apt repository.
if ! command -v docker >/dev/null 2>&1; then
  apt-get update
  apt-get install -y ca-certificates curl
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  # shellcheck disable=SC1091
  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi

# The worker starts user containers outside Compose: cap their logs here, or they fill the disk.
if [ ! -f /etc/docker/daemon.json ]; then
  cat > /etc/docker/daemon.json <<'JSON'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
JSON
  systemctl restart docker
fi

# Swap: builds can briefly need more memory than a small server has.
if ! swapon --show | grep -q .; then
  fallocate -l 4G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# Firewall: SSH, HTTP and HTTPS (443/udp is HTTP/3). Ports Docker publishes skip ufw, so the
# compose file binds everything else to 127.0.0.1.
apt-get update
apt-get install -y ufw
ufw allow OpenSSH
# sshd may listen on another port: enabling the firewall without it would lock everyone out.
for port in $(sshd -T 2>/dev/null | awk '$1 == "port" { print $2 }'); do
  ufw allow "$port/tcp"
done
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

# The user who ran sudo can use Docker without sudo (log in again for it to apply).
# Docker group membership is root on this machine: give it only to the deploy user.
if [ -n "${SUDO_USER:-}" ] && [ "$SUDO_USER" != root ]; then
  usermod -aG docker "$SUDO_USER"
fi

# Daily database backup at 03:00, and a weekly clean-up of old images and build cache.
cat > /etc/cron.d/deploycraft <<CRON
# Written by infra/scripts/server-setup.sh
SHELL=/bin/bash
0 3 * * * root bash "$repo/infra/scripts/backup.sh" >> /var/log/deploycraft-backup.log 2>&1
30 4 * * 0 root docker image prune -af --filter until=168h > /dev/null && docker builder prune -f --filter until=168h > /dev/null
CRON

echo "Server ready. Next: infra/README.md, \"Server-এ deploy\", step 4."
