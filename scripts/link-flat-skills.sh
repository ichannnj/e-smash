#!/usr/bin/env bash
set -euo pipefail

# Creates flat symlinks in .claude/skills/ pointing to the organized category
# folders under .agents/skills/ for tools that only scan one directory level.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET_DIR="$ROOT_DIR/.claude/skills"

mkdir -p "$TARGET_DIR"
find "$TARGET_DIR" -maxdepth 1 -type l -delete

count=0
for skill_dir in "$ROOT_DIR"/.agents/skills/*/*/; do
  [ -f "${skill_dir}SKILL.md" ] || continue
  skill_name="$(basename "$skill_dir")"
  ln -sfn "../../.agents/skills/$(basename "$(dirname "$skill_dir")")/$skill_name" "$TARGET_DIR/$skill_name"
  count=$((count + 1))
done

echo "Linked $count skills into $TARGET_DIR"
