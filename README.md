# Glance

A tiny Firefox extension that opens GitHub pull request and issue screenshots in a modal. The page stays where it is.

![A pull request screenshot open in the modal](docs/screenshot.png)

No toolbar button, no settings, no accounts. It does not send the page address or the image anywhere else.

## Features

- A normal click on a screenshot opens it over the pull request or issue
- Escape, or a click on the dark area, closes it
- The Tab key stays inside the modal while it is open
- Arrow keys move between screenshots in the same comment
- Click the image to see it at full size
- Command-click, Control-click, Shift-click, and middle-click still open the file

## Install

Mozilla has not signed Glance yet, so the steps depend on your browser.

| Browser | Permanent install |
|---|---|
| Zen, Firefox Developer Edition, Nightly or ESR | Yes, after you turn off signature checks |
| Standard Firefox or Beta | No. It ignores the setting. Use a [temporary add-on](#build-from-source) instead |

To turn off signature checks:

1. Open `about:config`.
2. Set `xpinstall.signatures.required` to `false`.
3. Leave that setting false. If you turn it back on, the browser disables this add-on.

This setting applies to every add-on, not only Glance.

### Download

1. Grab `Glance.xpi` from the [latest release](https://github.com/ndre-dev/Glance/releases/latest).
2. Open `about:addons`.
3. Open the gear menu. Choose **Install Add-on From File**.
4. Select the `.xpi` file.
5. Reload any open GitHub tabs.

### Build from source

```
git clone https://github.com/ndre-dev/Glance.git
cd Glance
./build.sh
```

The packed file is `dist/Glance.xpi`. Install it with the steps above.

You can also load the folder as a temporary add-on. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select `manifest.json`. That copy lasts until you quit the browser.

## Using it

Open a pull request or issue that contains a screenshot, and click the image.

GitHub turns those screenshots into links to `raw.githubusercontent.com`. A normal click opens that file in a new tab. This add-on keeps you on the page.

**Nothing happens when I click.** Reload the GitHub tab. The add-on only attaches to pages that load after it is installed.

**I want the file anyway.** Command-click the screenshot, or use **Open in new tab** in the modal.

## How it works

On GitHub, a screenshot in a pull request is an image inside a link:

```html
<a href="https://raw.githubusercontent.com/.../before.png">
  <img src="https://raw.githubusercontent.com/.../before.png" alt="Before">
</a>
```

The add-on listens for a plain left click on that kind of link. It cancels the navigation and opens the image that is already on the page. Links that are not images, including badges such as "Open in Cursor", are left alone.

Screenshots in the same comment share one modal, so a before and after pair can be stepped through with the arrow keys.

## Requirements

- Zen Browser, or Firefox 142 or later
- For a permanent install, a browser that allows unsigned add-ons. See [Install](#install)

## Check

```
node test/links.test.mjs
```

## Releasing

1. Set `version` in `manifest.json`. Mozilla signs each version only once.
2. Push a tag with the same number, such as `v1.2.0`.

The Build workflow then:

1. Tests the click rules and packs the add-on.
2. Signs it with Mozilla, when the secrets are set. The add-on stays unlisted, so it does not appear on addons.mozilla.org.
3. Publishes `Glance.xpi` to a GitHub release.

| Secret | What it is |
|---|---|
| `AMO_API_KEY` | The JWT issuer from the [addons.mozilla.org API keys page](https://addons.mozilla.org/developers/addon/api/key/) |
| `AMO_API_SECRET` | The JWT secret from the same page |

## Contributing

Issues and pull requests are welcome. The click rules live in [`lib/links.js`](lib/links.js), and the modal lives in [`content.js`](content.js). The aim is to keep it small and single purpose.

## License

[MIT](LICENSE)
