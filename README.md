<img src="https://raw.githubusercontent.com/Stine5830/Clienti.Umbraco.MediaClipboard/main/icon.png" alt="" width="64" align="right">

# Clienti.Umbraco.MediaClipboard

**Supports:** Umbraco 17.5+ (< 18). Backoffice text in English.

Adds **Copy** and **Paste** to the action menu (`⋯`) of every Media Picker in Umbraco 17. Editors can reuse an image on another page or in another property without searching the Media Library.

It builds on Umbraco's own clipboard, the same one Block List and Block Grid use for copy/paste. Copied images also show up in the backoffice clipboard, and they stay there across pages and browser sessions in the same browser.

## How editors use it

1. On a Media Picker that has an image, open `⋯` → **Copy**.
2. On another Media Picker (another page, a block, another language…), open `⋯` → **Paste** and choose the entry.
   - **Single picker:** the image replaces the current one. The editor is asked first if the picker already has an image.
   - **Multiple picker:** the images are added to the current selection. Images already in the picker are skipped, and the picker's max item count is respected.

You can also:
- **Copy one image from its card:** hover a picked image and click the copy icon next to the trash icon. Copying the same image again replaces its earlier clipboard entry and moves it to the top, so the clipboard doesn't fill up with duplicates.
- **Pick from the clipboard in "Choose media":** the dialog opens with a *From clipboard* row of copied images, so you don't need to browse the Media Library. This row ignores crops and focal point; use **Paste** to keep those.
- **See previews in the clipboard:** the clipboard list shows a thumbnail of each copied image instead of a generic icon.

The card button, the *From clipboard* row and the previews are added to Umbraco's built-in elements after they render (see `client/src/enhancers.ts`), because Umbraco has no extension points for them. If a future Umbraco version changes that markup, these extras won't appear, but nothing else breaks. Check them after Umbraco upgrades.

The paste dialog only lists clipboard entries the target picker can accept:
- the media still exists and isn't in the recycle bin
- the media type is allowed by the picker's "Accepted types" setting
- the media is inside the picker's start node (if one is set)

Focal point and crops are copied with the image and adapted to the target picker: the focal point is kept only if the picker allows local focal points, and only crops the picker defines are kept. Each pasted item gets a new item key.

All clipboard data is validated before use, because it is read back from browser storage. Malformed or foreign entries are ignored and never break the paste dialog.

## Install

```
dotnet add package Clienti.Umbraco.MediaClipboard
```

Or reference the project or the `.nupkg` from `artifacts/`. No configuration is needed.

## Develop

```
cd client
npm install
npm run build   # type-check + bundle (production: no source maps) into src/.../wwwroot/App_Plugins/ClientiMediaClipboard/dist
npm run watch   # rebuild on change
npm test        # unit tests (sanitising, paste rules, fuzzing)
dotnet pack src/Clienti.Umbraco.MediaClipboard -c Release -o artifacts   # runs npm ci + build first
```

The client is built against `@umbraco-cms/backoffice` 17.5.3.

| File | Purpose |
|---|---|
| `client/src/manifests.ts` | Clipboard property context, Copy/Paste property actions, translators |
| `client/src/copy-translator.ts` | Media Picker value → clipboard entry (`clientiMedia`) |
| `client/src/paste-translator.ts` | Clipboard entry → Media Picker value, plus compatibility check |
| `client/src/paste-action.ts` | Paste property action (uses `picker-logic.ts`) |
| `client/src/picker-logic.ts` | Pure paste rules: replace vs. append, max items, duplicates, crops/focal point (unit tested) |
| `client/test/` | Vitest unit tests |

## License

MIT, see [LICENSE](LICENSE).
