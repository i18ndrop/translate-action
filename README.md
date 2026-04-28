# i18nDrop Translate Action

Translate your i18n files automatically on every push. AI-powered, placeholder-safe, QA-checked.

## Features

- 🌐 **20+ languages** — Japanese, Korean, Chinese, Spanish, French, German, and more
- 🛡 **Placeholder protection** — `{{name}}`, `{count}`, `%s` stay intact
- ✅ **QA checks** — Missing keys, broken placeholders, empty values detected
- 📁 **Multiple formats** — JSON, TOML, YAML
- 🔀 **Commit or PR** — Push directly or create a review-ready Pull Request

## Quick Start

```yaml
# .github/workflows/i18n.yml
name: Translate i18n files
on:
  push:
    paths:
      - 'src/locales/en.json'

jobs:
  translate:
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@v4

      - uses: i18ndrop/translate-action@v1
        with:
          api_key: ${{ secrets.I18NDROP_API_KEY }}
          source: src/locales/en.json
          targets: ja,ko,zh
```

## Inputs

| Input | Required | Default | Description |
|-------|----------|---------|-------------|
| `api_key` | ✅ | — | Your i18nDrop API key ([get one free](https://i18ndrop.com)) |
| `source` | ✅ | — | Path to source i18n file |
| `targets` | ✅ | — | Comma-separated target language codes |
| `source_lang` | | `en` | Source language code |
| `mode` | | `commit` | `commit` (push to branch) or `pr` (create Pull Request) |
| `output_dir` | | same as source | Output directory for translated files |
| `commit_message` | | `chore(i18n): update translations via i18nDrop` | Custom commit message |

## Outputs

| Output | Description |
|--------|-------------|
| `translated_files` | Comma-separated list of translated file paths |
| `warnings` | JSON array of QA warnings |

## Examples

### Translate on push, commit directly

```yaml
- uses: i18ndrop/translate-action@v1
  with:
    api_key: ${{ secrets.I18NDROP_API_KEY }}
    source: locales/en.json
    targets: ja,ko,zh,es,fr
```

### Create a Pull Request for review

```yaml
- uses: i18ndrop/translate-action@v1
  with:
    api_key: ${{ secrets.I18NDROP_API_KEY }}
    source: src/i18n/en.json
    targets: ja,de
    mode: pr
  env:
    GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

### Translate TOML files

```yaml
- uses: i18ndrop/translate-action@v1
  with:
    api_key: ${{ secrets.I18NDROP_API_KEY }}
    source: locales/en.toml
    targets: ja,ko
```

### Custom output directory

```yaml
- uses: i18ndrop/translate-action@v1
  with:
    api_key: ${{ secrets.I18NDROP_API_KEY }}
    source: messages/en.json
    targets: ja
    output_dir: public/locales
```

## Supported Languages

`ja` Japanese, `ko` Korean, `zh` Chinese (Simplified), `zh-TW` Chinese (Traditional), `es` Spanish, `fr` French, `de` German, `pt` Portuguese, `it` Italian, `ru` Russian, `ar` Arabic, `hi` Hindi, `th` Thai, `vi` Vietnamese, `id` Indonesian, `tr` Turkish, `nl` Dutch, `pl` Polish, `sv` Swedish, `da` Danish

## Get Your API Key

1. Visit [i18ndrop.com](https://i18ndrop.com)
2. Sign up (free)
3. Copy your API key
4. Add it to your repo: Settings → Secrets → `I18NDROP_API_KEY`

## License

MIT
