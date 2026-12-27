# Updating Reef on Omarchy

Run `t3-reef-update --check` for local status. Run `t3-reef-update` to update a
clean, committed `feat/reef` checkout, including new local commits. Use
`--rebuild` to rebuild the same revision. Successful deployments can reload
T3, so save unsent work first.

The Omarchy post-update hook calls `--auto` in the foreground. It skips
unchanged desktop versions and other frontend selections. A failed build
doesn't interrupt Omarchy. If a release tag is late, retry the command once
it exists. Updates outside Omarchy need a manual run.

The updater targets the stable `t3code-bin` package and the originally approved
directory in `~/.local/share/t3code-reef`. Its folder name stays fixed across
versions. The active build's `.reef-build.json` records the actual release and
source commit. The updater never edits T3 settings.

For a new tag the updater merges the net changes since the last release in
memory. It checks and builds a detached worktree, then fast-forwards the
local branch. The release is the merge's first parent so a shallow checkout
can identify the next base. There is no push. If git reports a conflict, the
original checkout is unchanged. Integrate the matching release manually
before retrying. If the directory exchange fails after the fast-forward,
retry from the updated branch.

Each successful swap leaves the old build under
`~/.local/share/t3code-reef/backups/`. To use it, select that directory in
**View → Use Custom Frontend…**. Select the original directory again to resume
automatic updates. **View → Restore Bundled Frontend** disables Reef.

To install or refresh the command from the repo root:

```sh
install -Dm755 scripts/reef/t3-reef-update ~/.local/bin/t3-reef-update
omarchy hook install post-update scripts/reef/t3-reef-update.hook
```

To disable just the hook, move `t3-reef-update.hook` out of
`~/.config/omarchy/hooks/post-update.d/`.
