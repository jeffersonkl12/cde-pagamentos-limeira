# Disk almost full or full (spec OP-04: alarm at 80%)

A full disk stops uploads, the database (PostgreSQL stops writing) and the backups. Act at the 80% alarm, not at 100%.

## 1. See what is using it

```bash
df -h                                   # the host
docker system df                        # images, containers, volumes, build cache (read-only command)
du -sh /srv/backups                     # backups
```

`GET /api/v1/health/deep` shows `disk.usedPercent` and `freeBytes` of the files volume.

## 2. Free space, safest first

1. **Old backups:** lower `BACKUP_KEEP_DAYS` or delete the oldest folders in the backup directory, after confirming the off-site copy exists.
2. **Orphan files:** uploads nobody linked are removed after 24 h by a job; run it now: `$C run --rm api node dist/cli/collect-orphans.js`.
3. **Docker logs:** rotation is on (`LOG_MAX_SIZE`, `LOG_MAX_FILES`); lower them if the logs are still large.
4. **Old images and build cache:** `docker image prune` and `docker builder prune` remove only unused images and cache. **Do not** run `docker system prune --volumes`, `docker volume rm` or `docker compose down -v`: they delete the database and the files.
5. **Project archive:** projects are archived 60 days after full delivery, but their files stay. Moving cold files to another disk or to object storage is a planned change, not an emergency step.

## 3. Grow the disk

Resize the volume at the provider, grow the file system, check `df -h`. If the files outgrow one disk for good, plan object storage (S3-compatible): the storage layer is behind the `FileStorage` abstraction, so it is one more implementation plus a copy of the existing files, and the database does not change. It is not built yet.

## 4. If PostgreSQL already stopped

Free space as above, then `$C up -d db`, wait for `healthy`, then `$C up -d`. PostgreSQL recovers by itself from its log. If it does not start, do **not** delete anything in the volume: restore from backup ([restore.md](restore.md)).
