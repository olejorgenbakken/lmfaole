# Security policy

## Reporting a vulnerability

Do not open a public issue for a suspected vulnerability or exposed credential.
Use GitHub's private vulnerability reporting feature when available, or contact
the repository owner privately through the contact method listed on their GitHub
profile.

## Credential handling

- Never commit passwords, API tokens, OAuth client secrets, refresh tokens,
  service-role keys, private keys, production data, or personal exports.
- Browser-exposed `VITE_*` variables are public. Only Supabase publishable
  credentials may be used there.
- Keep local credentials in ignored `.env.local` files or a managed secret
  store. Use `.env.example` only for placeholders.
- Revoke and rotate any credential that may have been committed. Removing it
  from the latest tree does not remove it from Git history.
- Do not put real email addresses, customer records, inbox content, or
  production identifiers in tests or documentation. Use synthetic fixtures.

## Repository checks

Pull requests and pushes run Gitleaks against the full Git history. Developers
should install Gitleaks and enable the local pre-commit hook:

```sh
./scripts/setup-git-hooks.sh
```

A clean scan is a control, not proof that a repository contains no sensitive
information. Review diffs, test fixtures, commit metadata, workflow logs, and
GitHub issues/PR discussions before changing repository visibility.
