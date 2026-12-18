# Markdown Preview Lightbox

[English](README.md) | 简体中文

在**编辑器自带的 Markdown 预览**里单击图片、SVG 或 Mermaid 图，就会进入看大图模式，可以自由缩放和拖动，体验和各类聊天、Agent 软件里点开图片一样。

支持 **VS Code、Cursor、Windsurf、VSCodium** 等基于 VS Code 的编辑器。不用设置，没有命令，也不依赖其他库。它用的是官方的 `markdown.previewScripts` 扩展点，所以你照常用自带预览就行（`Cmd/Ctrl+Shift+V`、`Cmd/Ctrl+K V`）。

![Markdown 预览中的看大图模式](images/screenshot.png)

## 功能

- **单击打开**预览里的任意图片、内嵌 SVG 或 Mermaid 图。鼠标移到能打开的内容上会变成放大镜指针。
- **触控板**：双指捏合缩放，双指滑动平移。
- **鼠标**：滚轮以指针位置为中心缩放，按住拖拽平移。
- **双击**在「适应窗口」和「100% 原始大小」之间切换。
- 用 `←` / `→` **浏览**文档里的所有图片。
- **底部工具栏**：上一张/下一张、缩小 / 缩放百分比（点一下回到 100%）/ 放大、向左/向右旋转、适应窗口并重置、关闭。
- 位图放大到 400% 以上会改用像素化显示（`image-rendering: pixelated`），方便看截图细节。
- SVG 和 Mermaid 放到多大都清晰，背景沿用预览的背景色，浅色、深色主题下的图都看得清。
- 带链接的图片仍然按链接处理；很小的图标和徽章会被忽略。

## 操作一览

| 操作 | 方式 |
| --- | --- |
| 打开 | 单击图片 / 图表 |
| 缩放 | 双指捏合、鼠标滚轮、`Cmd/Ctrl` + 滚轮、`+` / `-` |
| 平移 | 拖拽、双指滑动 |
| 适应窗口 ↔ 100% | 双击 |
| 100% | `1`，或点工具栏的百分比 |
| 适应窗口并重置旋转 | `0` |
| 旋转 | `R`（向右）/ `Shift+R`（向左） |
| 上一张 / 下一张 | `←` / `→` |
| 关闭 | `Esc`，或点空白处 |

## 安装

- **VS Code**：在扩展面板搜索 *Markdown Preview Lightbox*，或从 Visual Studio Marketplace 安装 `shitan-677.markdown-preview-lightbox`。
- **Cursor / Windsurf / VSCodium**：直接在扩展面板搜索（这些编辑器用的是 [Open VSX](https://open-vsx.org/extension/shitan-677/markdown-preview-lightbox)）。
- **手动安装**：从 [GitHub Releases](https://github.com/ShiTan-677/markdown-preview-lightbox/releases) 下载 `.vsix`，然后运行 `code --install-extension markdown-preview-lightbox-x.y.z.vsix`（Cursor 用 `cursor --install-extension …`）。

装好后，已经打开的预览要关掉重开，或者执行 **Developer: Reload Window**。

## 说明

- 只支持**自带**的 Markdown 预览。自己另做一套预览的扩展（比如 Markdown Preview Enhanced）不受影响。
- **Cursor** 默认用它自己的 *Markdown Editor* 打开 `.md`（右上角可以切换渲染/源码的那个）。这个编辑器画在 Cursor 主界面里，不在网页容器里，扩展改不了它，所以看大图在里面用不了。两个办法：在纯文本编辑器里按 `Cmd/Ctrl+Shift+V` 打开自带预览；或者把自带预览设为 `.md` 的默认打开方式：

  ```json
  "workbench.editorAssociations": { "*.md": "vscode.markdown.preview.editor" }
  ```

  要编辑时点右上角「打开源文件」，或用「重新打开编辑器的方式…」。
- 要在自带预览里显示 Mermaid 图，需要装一个 Mermaid 扩展，比如 [Markdown Preview Mermaid Support](https://marketplace.visualstudio.com/items?itemName=bierner.markdown-mermaid)。
- 单击图片就会打开看大图，所以双击图片不再跳回编辑器；双击文字仍然会跳。

## 开发

```bash
npm install          # 安装无头测试用的 puppeteer-core
npm test             # 用本机 Chrome 打开 test/fixture.html 跑 test/run.mjs
npm run package      # 打包 .vsix
```

扩展的全部代码就是 [`media/lightbox.js`](media/lightbox.js) 和 [`media/lightbox.css`](media/lightbox.css) 两个文件。

## 许可证

[MIT](LICENSE)
