# Source Safety Scan

The source-only currency checkpoint is designed to exclude:

- `apps/api/.env`
- `apps/web/.env.local`
- Firebase service-account JSON files
- private-key blocks
- PostgreSQL database backups
- `node_modules`
- generated Prisma client files
- `.next`, `dist`, and coverage output
- `.git` history

Safe `.env.example` placeholders are included. The patch script also refuses to overwrite the real API or web environment files.

Before committing locally, verify:

```powershell
git check-ignore -v apps/api/.env apps/web/.env.local
git ls-files -- apps/api/.env apps/web/.env.local
```

The second command must return no output.
