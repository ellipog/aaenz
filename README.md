<p align="center">
  <a href="https://aaen.studio">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="public/assets/logo-mark-light.png">
      <img src="public/assets/logo-mark.png" alt="aaen studios" width="96">
    </picture>
  </a>
</p>

<h1 align="center">aaen.studio</h1>

<p align="center">The website of Aaen Studios.</p>

<p align="center">
  <a href="https://loom.rip">織 LOOM</a> 〜
  <a href="https://calxlang.com">算 CALX</a> 〜
  <a href="https://calcitemc.com">晶 CALCITE</a> 〜
  <a href="https://aaen.studio/#stellar">星 STELLAR</a>
</p>

<p align="center">
  <a href="https://aaen.studio">
    <img src="https://aaen.studio/opengraph-image" alt="aaen studios share card">
  </a>
</p>

## Plates

Drawn by [`engine.ts`](components/ascii/engine.ts) from [`programs.ts`](components/ascii/programs.ts).

| Plate | Glyphs | On |
|---|---|---|
| `hero` | 光 翼 羽 天 | home |
| `threads` | 〜 書 読 消 | loom |
| `spindle` | 式 算 解 | Calx |
| `frontier` | 砂 草 森 山 人 | Calcite |
| `rays` | 目 田 口 光 | home |
| `world` | 草 土 石 鉄 人 | Stellar |
| `stream` | 言 語 人 | contact |
| `shore` | 星 骨 身 肉 | footer |
| `kanji` | 無 空 虚 | 404 |
| `current` | 〜 ︴ | background |

## Running it

```sh
bun install
bun run dev
```

## Environment

All optional, in `.env.local`.

| Variable | For |
|---|---|
| `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL` | Contact form |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Email shown on the page |
| `CURSEFORGE_API_KEY` | Download count |
| `ADMIN_PASSWORD_HASH` (`bun scripts/admin-hash.ts <file>`), `ADMIN_SESSION_SECRET` | `/admin` sign-in |
| `MAIL_API_URL`, `MAIL_API_TOKEN` | The mail worker, for `/admin` and `/mcp` |
| `OAUTH_ISSUER` | `/mcp` OAuth issuer, default `https://aaen.studio` |

## Mail

hi@aaen.studio goes through the worker in [`mail-worker/`](mail-worker/): it forwards each mail to Gmail, keeps it in D1, files it into its conversation, and sends through Resend. `/admin` reads and sends through it; `/mcp` is the same mail for agents (OAuth, approved with the `/admin` sign-in; connected apps are listed and revoked at `/admin/apps`).

```sh
cd mail-worker
bunx wrangler d1 execute aaen-mail --remote --file=migrations/<file>.sql   # schema changes
bunx wrangler deploy
```

## Layout

| Folder | |
|---|---|
| [`app/`](app/) | Pages, share cards, API routes |
| [`components/ascii/`](components/ascii/) | Plate engine and plates |
| [`components/`](components/) | Header, footer, cursor, scroll rail, contact form |
| [`lib/`](lib/) | Stellar mods, share-card helpers, admin auth, mail client, OAuth, MCP tools |
| [`mail-worker/`](mail-worker/) | Cloudflare Email Worker and mail API |
| [`public/assets/`](public/assets/) | Logo and source images ([prompts](prompts.md)) |
| [`docs/`](docs/) | Specs and research notes |

Design rules: [STYLE.md](STYLE.md). A push to `master` deploys aaen.studio.

<p align="center"><sub>AAEN STUDIOS ・ © MMXXVI</sub></p>
