#!/bin/sh
set -eu

if ! command -v gitleaks >/dev/null 2>&1; then
  echo "Install Gitleaks first: https://github.com/gitleaks/gitleaks#installing"
  exit 1
fi

chmod +x .githooks/pre-commit .githooks/pre-push
git config core.hooksPath .githooks
echo "Git hooks enabled:"
echo "  pre-commit: Gitleaks + npm run check (lint, UI/agent guards, Prettier, types, build)"
echo "  pre-push:   full Playwright suite; Supabase pgTAP when supabase/ changes"
