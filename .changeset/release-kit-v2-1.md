---
type: minor
area: releases
---

- Added Cargo.toml, pyproject.toml and Cargo.lock support to release-kit version files, so Rust and Python projects bump their own version too
- Fixed the release kit rewriting package.json and other version files with its own indentation: only the version now changes
- Improved the release messages to say when pushing the tag also deploys production through a repo's own workflow
