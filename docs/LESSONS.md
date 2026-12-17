# LESSONS — Repository-wide Known Errors and Problems

Cross-service and infrastructure problems (Compose, Docker, environment, git). Lessons about one service live in that service's own `docs/LESSONS.md`.

Read this before implementing, so the same problem is not repeated.

- Add an entry only after the user approves it.
- Record significant bugs and non-obvious causes, not typos.
- Newest entries go first. Update an existing entry instead of duplicating it.
- Write in English.

## Entry template

```markdown
## YYYY-MM-DD — Short title

- **Symptom:** what was observed, including the error message
- **Context:** where and when it happens
- **Root cause:** why it happens
- **Resolution:** what was changed
- **Prevention:** what to do from now on
- **Related files:** paths
```

---

## 2026-12-17 — Full disk freezes Docker Desktop

- **Symptom:** every `docker` command (`ps`, `compose build`, `version`) hung until it timed out, and the Docker socket did not answer `_ping`. `df -h /` showed 100% used with about 100 MB free.
- **Context:** repeated image builds and test runs on a developer machine using Docker Desktop (virtual machine disk under `~/.docker`).
- **Root cause:** the host disk filled up, and the Docker Desktop virtual machine stopped responding instead of failing with a clear error.
- **Resolution:** freed space on the host (emptied the Trash) and restarted the `docker-desktop` user service; containers and volumes were kept.
- **Prevention:** run `df -h /` when Docker commands hang, before debugging anything else. Keep several GB free; clean build cache with `docker builder prune` (never `system prune` or volume removal without approval). When a command hangs, kill the leftover `docker compose` processes you started.
- **Related files:** none
