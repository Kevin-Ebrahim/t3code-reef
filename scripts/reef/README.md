# Updating Reef on Omarchy

## First install

This optional workflow is for Omarchy with the stable `t3code-bin` package, Python 3, Git, Vite+ and GNU `mv` with `--exchange` support. The updater expects the `feat/reef` branch in `~/Repos/t3code-reef`. Use that path for the clone in the [build instructions](../../.github/README.md#install).

After building, copy the output to a dedicated folder. The folder name stays the same across releases because T3 remembers the path you approve. Run these commands from the repository root.

```sh
target="$HOME/.local/share/t3code-reef/0.1.16-26a0aacb"
mkdir -p "$HOME/.local/share/t3code-reef"
mkdir "$target" && cp -a apps/web/dist/. "$target/"
printf '%s\n' "$target"
```

If the target already exists, leave it in place. In T3 Code, select **View → Use Custom Frontend…** and choose the printed folder. Approve it only if you trust the code. The hook can replace the selected frontend on future system updates.

Install the command and hook from the repository root, then check the selection.

```sh
install -Dm755 scripts/reef/t3-reef-update ~/.local/bin/t3-reef-update
omarchy hook install post-update scripts/reef/t3-reef-update.hook
t3-reef-update --check
```

On a first install, run `t3-reef-update` once to validate the build and record its revision. The initial copy becomes the first backup.

## Subsequent updates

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

To disable just the hook, move `t3-reef-update.hook` out of
`~/.config/omarchy/hooks/post-update.d/`.
