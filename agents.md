# 刷题小程序开发规范

## 技术栈
- **框架**: 微信小程序原生框架 (`Component({...})` 而非 `Page({...})`)
- **渲染器**: WebView (默认)
- **导航**: `navigationStyle: "custom"` — 页面内自定义导航栏
- **数据**: `localStorage` via `wx.getStorageSync` / `wx.setStorageSync`，暂未接入云开发
- **无构建/测试/包管理** — 原生小程序工程，无 npm scripts、无 test framework

## 页面路由

| 路径 | 功能 |
|---|---|
| `pages/index/index` | 首页 — 题库列表、新建题库 |
| `pages/bank-detail/bank-detail` | 题库详情 — 题目列表、增删改、开始练习 |
| `pages/question-editor/question-editor` | 题目编辑 — choice / fill / essay 三种题型 |
| `pages/practice/practice` | 刷题练习 — 答题、判题、结果展示 |
| `pages/import/import` | 导入 .docx → 自动解析为题目 |
| `pages/logs/logs` | 启动日志 |

## Storage 结构

两个独立 key:
- `'logs'` — 启动时间戳数组 `number[]` (由 `app.js` 维护)
- `'questionBanks'` — 主数据 `Bank[]`

## 数据模型

```
questionBanks: Bank[]   (localStorage key: 'questionBanks')
  Bank {
    id: string,          // Date.now().toString(36) + Math.random().toString(36).slice(2,6)
    name: string,
    questionCount: number,
    createdAt: string,   // new Date().toLocaleDateString('zh-CN')
    lastPracticedAt: string | null,
    questions: Question[]
  }
  Question {
    id: string,          // same pattern as Bank.id
    type: "choice" | "fill" | "essay",
    stem: string,
    options: string[],          // choice only, 4 items
    correctAnswer: string,      // choice only, "A"|"B"|"C"|"D"
    fillAnswers: string[],      // fill only, starts with ['']
    referenceAnswer: string,    // essay only
    explanation: string,
    createdAt: string           // new Date().toLocaleDateString('zh-CN')
  }
```

## 代码规范
- 所有页面使用 `Component({...})` 而非 `Page({...})`
- 页面参数通过 `getCurrentPages()` 读取 `page.options`（**必须**加 `page && page.options` 三段判空，同时在 `pageLifetimes.show()` 中加后备重试）
- 状态栏高度通过 `wx.getSystemInfoSync().statusBarHeight` 获取，包裹 `try/catch`，默认值 44
- `require` 使用相对于项目根的相对路径：`require('../../utils/xxx')`

## 常见坑

### `wx:key="*this"` 导致渲染错乱
`wx:for` 遍历原始类型数组（如 `['', '', '', '']`）时，`*this` 键值重复会导致虚拟 DOM diff 错乱（输入串扰、`unknown removedNode`）。**直接省略 `wx:key`** 即可。代码中的 `fillAnswers` (`practice.wxml:30`) 目前仍使用 `*this` — 这是已知坑点。

### 主观题判题逻辑
`practice.js` 中主观题 (essay) 只要非空即算正确 (`correct = true`)，不做语义匹配。

## 项目配置
- `project.config.json`: `"es6": false`, `"enhance": false` — 不要开启 Babel 转译/增强编译，否则会注入 `@babel/runtime`（项目无此模块，运行时报错）。lib 3.16.1 原生支持 ES6。
- `project.private.config.json` 会覆盖 `project.config.json`，注意 `skylineRenderEnable: false`（Skyline 渲染器在本项目会引发内部崩溃）。
- `.gitignore` 忽略 `project.private.config.json`、`*.local`、`node_modules/`、`miniprogram_npm/`。

## 工具模块
- `utils/docx-parser.js` — .docx 解析器（ZIP 解包 + pako inflate 解压 + XML 文本提取），依赖同目录下的 `pako-inflate.min.js`。导出 `extractDocxText(arrayBuffer)`
- `utils/question-parser.js` — 纯文本 → `Question[]` 转换，支持判断/选择/填空/简答四种题型。使用全角→半角正则匹配，可处理 inline options 和跨行选项。导出 `parseQuestions(text)`
- `utils/pako-inflate.min.js` — pako v1 的 deflate 解压库（raw inflate 模式），被 `docx-parser.js` 引用
- `utils/util.js` — `formatTime(date)` 工具函数

## 关键约束 (MVP)
1. 数据仅存本地，不考虑云开发/云函数/云数据库
2. 不引入排行榜、积分、用户系统
3. 核心闭环: 展示题目 → 选择答案 → 判断对错
