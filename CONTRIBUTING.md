# Contributing to Claude RPG

Thank you for your interest in contributing to Claude RPG.

## Development Setup

Requirements:
- Node.js `>= 20` (CI runs Node 20 and Node 22)
- npm

```bash
npm ci
npm run build
npm run verify
```

`npm run verify` runs strict TypeScript typechecking (`tsc --noEmit` for source and tests) and the full Vitest suite (including property-based fuzz tests) with coverage thresholds.

## Pull Requests

1. Fork the repository and create a feature or fix branch from `main`.
2. Keep changes focused and covered by unit, integration, or property-based tests.
3. Verify locally before opening a pull request:
   - `npm run build`
   - `npm run verify`
   - `npx --yes @dogfood-lab/atlas@1.28.0 check` (regenerate `atlas/` if structural boundaries changed)
4. Ensure no secrets, API keys, or local paths are included in commits.

## Security

Please report security vulnerabilities privately rather than opening a public issue. See [SECURITY.md](SECURITY.md) for reporting instructions and response timelines.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
