# Contributing to mesh-budget

Thanks for helping improve `mesh-budget`. Every lint rule is designed as a small, self-contained module with deterministic unit tests—making new rules and format checks straightforward to contribute.

## Development Setup

Prerequisites:
- Rust toolchain (`1.75` or newer) via [rustup](https://rustup.rs/)
- Git

Clone and verify your local environment:

```bash
git clone https://github.com/cancixx/mesh-budget.git
cd mesh-budget
cargo test
```

Before opening a pull request, run formatting and lint checks:

```bash
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

## Adding a New Lint Rule

Most feature contributions add a single asset check (for example: UV bounds checks, unused vertex attributes, Godot `.import` validation, Unity `.meta` checks, or 3D audio mono enforcement).

When adding a rule:

1. **Keep it engine-neutral by default.** Core checks should parse standard asset files (`.glb`, `.gltf`, `.png`, `.wav`) without spawning Blender, Godot, or Unity. Engine-specific metadata checks should live behind explicit config flags or file-extension matchers.
2. **One rule, one module.** Place the check logic in its own module with a stable rule ID (e.g. `mesh/uv-out-of-bounds`, `audio/mono-required`).
3. **Include minimal test fixtures.** Add both a passing and a failing fixture (generated in code or as tiny `< 10 KB` binary fixtures) so tests run fast in CI without downloading large assets.
4. **Expose config and CLI flags.** Wire thresholds into `.mesh-budget.toml` and CLI flags consistently, with sensible opt-in defaults that do not break existing configs.
5. **Document the rule.** Add the new rule ID, supported formats, and config option to `README.md` and `CHANGELOG.md` (`[Unreleased]`).

## Pull Request Process

1. Check open issues (especially `good first issue` and `help wanted`) or open an issue first for larger architectural changes.
2. Create a focused branch (`feat/rule-uv-bounds`, `fix/wav-header-chunk`).
3. Keep diffs tight—avoid unrelated formatting or refactoring outside the files you touch.
4. Ensure all tests, `cargo fmt --check`, and `cargo clippy` pass locally.
5. Describe **what** changed and **how you tested it** in your PR description.

## Reporting Bugs

When filing an issue, include:
- `mesh-budget --version` and your OS
- The exact command or `.mesh-budget.toml` snippet used
- The asset format (`.glb`, `.gltf`, `.png`, `.wav`) and a minimal reproducible file or header summary if possible
- Actual vs. expected output and exit code

All contributors are expected to follow our [Code of Conduct](CODE_OF_CONDUCT.md).
