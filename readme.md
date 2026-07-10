# EditorJS Collab Chat

协作聊天 Block Tool，为 [Editor.js](https://editorjs.io/) 提供可嵌入笔记内容中的多人协作聊天能力。

## 功能特性

- 多人消息流，支持发起人、参与者、机器人参与者
- 图片消息，支持上传、预览和点击放大
- @ 提及候选人选择
- 邀请参与者加入当前协作聊天
- 聊天关闭状态控制
- 只读模式渲染
- 支持本地模式与宿主实时模式

## 构建

```bash
npm install
npm run build
```

构建产物：

- `dist/collabChat.umd.js`
- `dist/collabChat.mjs`
- `dist/index.d.ts`

## 同步到 QNotes

项目内提供了一键构建并拷贝到 QNotes vendor 目录的脚本：

```bash
npm run build:copy
```

或 Windows 下执行：

```bat
build_dist_copy.bat
```

默认会同步到：

```text
QNotes/public/vendor/editorjs-collab-chat/
```

## 宿主接入

页面中引入 UMD 产物：

```html
<script src="/vendor/editorjs-collab-chat/collabChat.umd.js"></script>
```

引入后，全局类名为：

```js
window.CollabChat
```

Editor.js 注册示例：

```js
const editor = new EditorJS({
  holder: 'editorjs',
  tools: {
    collabChat: {
      class: window.CollabChat,
      config: {
        placeholder: '输入消息，Enter 发送，Shift+Enter 换行',
      },
    },
  },
});
```

## 主要配置项

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `uploader` | `object` | 图片上传器，至少实现 `uploadByFile` |
| `getCurrentUser` | `() => ChatUserRef \| null` | 返回当前用户 |
| `getCurrentNoteId` | `() => number \| null` | 返回当前笔记 ID |
| `requestChatState` | `(blockId) => Promise<...>` | 拉取实时状态 |
| `appendChatMessage` | `(blockId, payload) => Promise<...>` | 发送消息 |
| `inviteParticipants` | `(blockId, payload) => Promise<...>` | 邀请参与者 |
| `closeChat` | `(blockId) => Promise<...>` | 关闭聊天 |
| `listMentionCandidates` | `() => Promise<...>` | 列出 @ 候选人 |
| `listMentionCandidateGroups` | `() => Promise<...>` | 列出分组候选人 |
| `showMessage` | `(message, type) => void` | 宿主消息提示 |
| `placeholder` | `string` | 输入框占位文案 |

## 数据结构

Block 数据类型为 `collabChat`，核心字段包括：

```json
{
  "type": "collabChat",
  "data": {
    "version": 2,
    "initiator": { "id": 1, "label": "张三" },
    "status": "open",
    "createdAt": 1700000000000,
    "closedAt": null,
    "closedBy": null,
    "messages": []
  }
}
```

## 开发说明

```bash
npm run dev
```

项目结构：

```text
editorjs-collab-chat/
├── src/
│   ├── index.ts
│   ├── index.css
│   └── types.ts
├── scripts/
│   └── build_dist_copy.mjs
├── dist/
├── package.json
└── vite.config.js
```

## 许可证

[MIT](https://opensource.org/licenses/MIT)
