# Security Policy

## Supported Versions

Only the latest minor release line receives security fixes.

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | :white_check_mark: |
| < 0.1.0 | :x:                |

## Threat Model

`mesh-budget` inspects untrusted 3D meshes, textures, and audio files (`.glb`, `.gltf`, `.png`, `.wav`) in local developer environments, Blender bridges (`scripts/blender_export_check.py`), and CI pipelines. Issues such as:

- Unbounded memory allocation, infinite loops, or crashes triggered by malformed binary headers/chunks (GLB, PNG, WAV)
- Path traversal when scanning directories, resolving external glTF buffer/image URIs, or writing output reports
- Command or shell injection in GitHub Action inputs or Blender wrapper scripts

are treated as security vulnerabilities.

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues or pull requests.**

Report vulnerabilities privately via GitHub Security Advisories:

- **URL:** https://github.com/cancixx/mesh-budget/security/advisories/new

Include as much of the following as possible:

- Affected version(s), Node.js version, and OS/platform
- Minimal reproduction steps or a crafted sample asset that triggers the issue
- Observed impact (OOM, hang, path escape, arbitrary file read/write, command execution, etc.)
- Suggested remediation, if any

## Response Timeline

- **Acknowledgment:** Within 48 hours of receipt
- **Triage & Severity Assessment:** Within 5 business days
- **Fix & Coordinated Disclosure:** Targeted within 14–30 days depending on severity; credit is given in the release notes and advisory unless you prefer anonymity.
