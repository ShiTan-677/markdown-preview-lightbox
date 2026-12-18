# Markdown Preview Lightbox

English | [简体中文](README.zh-CN.md)

Click an image, SVG or Mermaid diagram in the **built-in Markdown preview** to open it in a lightbox where you can zoom and pan freely, like the image viewers in chat and agent apps.

Works in **VS Code, Cursor, Windsurf, VSCodium** and other VS Code–based editors. No settings, no commands, no dependencies. It hooks into the official `markdown.previewScripts` extension point, so you keep using the normal preview (`Cmd/Ctrl+Shift+V`, `Cmd/Ctrl+K V`).

![Lightbox in the Markdown preview](images/screenshot.png)

## Features

- **Click to open** any image, inline SVG or Mermaid diagram in the preview. The cursor turns into a zoom-in cursor over things you can open.
- **Trackpad friendly**: pinch to zoom, two-finger scroll to pan.
- **Mouse friendly**: the wheel zooms around the cursor, drag to pan.
- **Double-click** switches between *fit to window* and *100% (1:1)*.
- **Browse** every image in the document with `←` / `→`.
- **Toolbar**: previous/next, zoom out / zoom % (click for 100%) / zoom in, rotate left/right, fit & reset, close.
- Raster images switch to crisp pixels (`image-rendering: pixelated`) at 400%+ for inspecting screenshots.
- SVG and Mermaid stay sharp at any zoom level and are shown on the preview's background, so diagrams for light or dark themes stay readable.
- Images inside links still behave as links, and tiny icons/badges are ignored.

## Shortcuts

| Action | Input |
| --- | --- |
| Open | Click an image / diagram |
| Zoom | Pinch, mouse wheel, `Cmd/Ctrl` + wheel, `+` / `-` |
| Pan | Drag, two-finger scroll |
| Fit ↔ 100% | Double-click |
| 100% | `1` or click the zoom % |
| Fit & reset rotation | `0` |
| Rotate | `R` (right) / `Shift+R` (left) |
| Previous / next image | `←` / `→` |
| Close | `Esc` or click the backdrop |

## Install

- **VS Code**: search for *Markdown Preview Lightbox* in the Extensions view, or install `shitan-677.markdown-preview-lightbox` from the Visual Studio Marketplace.
- **Cursor / Windsurf / VSCodium**: search the Extensions view (these use [Open VSX](https://open-vsx.org/extension/shitan-677/markdown-preview-lightbox)).
- **Manual**: download the `.vsix` from [GitHub Releases](https://github.com/ShiTan-677/markdown-preview-lightbox/releases) and run `code --install-extension markdown-preview-lightbox-x.y.z.vsix` (or `cursor --install-extension …`).

Already-open previews need to be closed and reopened (or run **Developer: Reload Window**) after installing.

## Notes

- Only the **built-in** Markdown preview is supported. Extensions that ship their own preview (e.g. Markdown Preview Enhanced) are not affected.
- **Cursor** opens `.md` files in its own *Markdown Editor* by default (the rich/raw toggle at the top right). That editor is drawn inside Cursor's own UI rather than in a webview, and extensions can't change it, so the lightbox can't work there. Either open the built-in preview with `Cmd/Ctrl+Shift+V` from a plain text editor, or make the built-in preview the default for Markdown files:

  ```json
  "workbench.editorAssociations": { "*.md": "vscode.markdown.preview.editor" }
  ```

  Use **Open Source** (top right) or **Reopen Editor With…** to edit.
- Mermaid diagrams need a Mermaid extension for the built-in preview, e.g. [Markdown Preview Mermaid Support](https://marketplace.visualstudio.com/items?itemName=bierner.markdown-mermaid).
- Opening an image takes the first click, so double-clicking an image no longer jumps to the editor. Double-clicking text still does.

## Development

```bash
npm install          # puppeteer-core for the headless test
npm test             # runs test/run.mjs against test/fixture.html with local Chrome
npm run package      # builds the .vsix
```

The whole extension is [`media/lightbox.js`](media/lightbox.js) and [`media/lightbox.css`](media/lightbox.css).

## License

[MIT](LICENSE)
