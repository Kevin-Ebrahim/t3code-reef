# Reef

An unofficial custom frontend for [T3 Code](https://github.com/pingdotgg/t3code). Reef is an independent fork and is not affiliated with or endorsed by T3 Tools, Inc.

[![Four butterfly koi and schools of minnows swimming around the new thread composer](./readme/reef.webp)](./readme/reef.mp4)

[Watch the 12-second demo](https://raw.githubusercontent.com/Kevin-Ebrahim/t3code-reef/feat/reef/.github/readme/reef.mp4) · [Install](#install) · [Customize](#customize) · [Update](#update)

Open a new thread and watch four butterfly koi swim beneath the composer. Each has its own markings, fins and rhythm. Their paths change from lap to lap. Move your pointer over the water and the fish turn away. Move it back over the composer and they swim past undisturbed.

The pond takes its colours from the active theme. It disappears when the conversation starts, pauses when hidden and shows a still frame when reduced motion is enabled.

## Install

This branch targets **T3 Code Desktop 0.1.16**. Use the matching desktop version, [Git](https://git-scm.com/) and [Vite+](https://viteplus.dev/guide/). The commands below use a POSIX shell.

```sh
git clone --branch feat/reef https://github.com/Kevin-Ebrahim/t3code-reef.git
cd t3code-reef
vp i --frozen-lockfile
(cd apps/web && APP_VERSION=0.1.16 vp build)
```

1. In T3 Code, open **View → Use Custom Frontend…**.
2. Choose **Browse…** and select the built `apps/web/dist` folder inside your clone.
3. Review the trust prompt, then select **Trust and Use**. Open a new thread.

Only load a build you trust. The frontend can access connected environments and run commands with your permissions. To switch back, choose **View → Restore Bundled Frontend**.

## Customize

Open **Settings → Appearance → Reef** to try changes in the live preview. Preferences are saved on this device.

| Setting            | Default | Options                                     |
| ------------------ | ------- | ------------------------------------------- |
| Lighting           | Glint   | Off, Glint, Depth or Caustics               |
| Light intensity    | 65%     | 0–150%                                      |
| Minnows            | 84      | 0–96 in steps of 12                         |
| Tail wakes         | On      | Faint trails behind the two nearer koi      |
| School interaction | On      | Minnows part around passing koi and regroup |

To change the swimming routes, speed or grid, edit [config.ts](../apps/web/src/components/chat/reef/config.ts) and rebuild the frontend.

## Update

To pick up new Reef commits for the same desktop version, run `git pull --ff-only` in the clone and repeat the install and build commands. Check the target version before rebuilding after a desktop update. You can use the bundled frontend while waiting for a matching build.

On Omarchy, the [optional updater](../scripts/reef/README.md) can rebuild your local branch against a new stable `t3code-bin` release. It expects a specific checkout and install directory. Follow the setup in that guide before enabling the hook.

## Credits

- [T3 Code](https://github.com/pingdotgg/t3code) provides the desktop app and web frontend. See the [upstream README](../README.md), [MIT license](../LICENSE) and [trademark policy](../TRADEMARK.md).
- [Koi Fetch](https://github.com/Kevin-Ebrahim/koi-fetch) provides the butterfly koi sprite and swimming motion.
- [ASCII Sharks](https://github.com/stackedlol/ascii-sharks) inspired the scene and provided the schooling simulation. See the [animation licenses](../apps/web/src/components/chat/reef/LICENSE).
