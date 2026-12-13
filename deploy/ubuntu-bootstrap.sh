#!/usr/bin/env bash
set -euo pipefail
# Developer workstation or dedicated TEST VPS only. Does not expose services publicly.
if [[ $EUID -eq 0 ]]; then echo 'Run as an unprivileged sudo-capable user'; exit 1; fi
sudo apt-get update
sudo apt-get install -y nginx mysql-client redis-tools python3 python3-venv python3-pip php-cli php-mysql php-mbstring php-xml php-curl php-zip php-bcmath unzip git curl
printf '\nInstall Composer, PHP 8.3+, Node 20+, MySQL 8+ and Redis 7+ separately as needed.\n'
printf 'Do not reuse production HRMS/POS database, Redis credentials or Telegram sessions.\n'
