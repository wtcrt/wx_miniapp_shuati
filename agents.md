# 刷题小程序开发规范

## 技术栈
- **框架**: 微信小程序原生框架 (`Component({...})` 而非 `Page({...})`)
- **渲染器**: WebView (默认) — Skyline 会引发内部崩溃 (`skylineRenderEnable: false`)
- **导航**: `navigationStyle: "custom"` — 页面内自定义导航栏
- **数据**: `localStorage` via `wx.getStorageSync` / `wx.setStorageSync`，暂未接入云开发
- **无构建/测试/包管理** — 原生小程序工程，无 npm scripts、无 test framework、无 `package.json`

## 页面路由

| 路径 | 功能 |
|---|---|
| `pages/index/index` | 首页 — 题库列表、新建题库、错题汇总 |
| `pages/bank-detail/bank-detail` | 题库详情 — 题目列表、增删改、搜索、筛选、开始练习 |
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
    wrongQuestionIds: string[],  // 错题 ID 列表
    questions: Question[]
  }
  Question {
    id: string,          // same pattern as Bank.id
    type: "choice" | "fill" | "essay",
    stem: string,
    options: string[],          // choice only, 4 items
    correctAnswer: string,      // choice only, "A"|"B"|"C"|"D"（多选题如 "BD"）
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
`wx:for` 遍历原始类型数组（如 `['', '', '', '']`）时，`*this` 键值重复会导致虚拟 DOM diff 错乱（输入串扰、`unknown removedNode`）。**直接省略 `wx:key`** 即可。代码中的 `fillAnswers` (`practice.wxml:33`) 目前仍使用 `*this` — 这是已知坑点。

### 主观题判题逻辑
`practice.js` 中主观题 (essay) 只要非空即算正确 (`correct = true`)，不做语义匹配。

### WXML `{{}}` 不支持方法调用
双大括号表达式**不支持调用任何 JS 原型方法**（如 `.includes()`, `.indexOf()`, `.push()` 等），遇到会静默返回 `false`/`undefined`。只能使用属性访问 `.length` `.key`、算术运算、三元表达式、逻辑运算。需要方法调用时，在 JS 中提前计算好布尔值传入 data，WXML 中直接读属性。

### `pageLifetimes.show()` 守卫导致不刷新
`bank-detail` 的 `show()` 中**不要加** `if (!this.data.bank)` 守卫，否则从 import 页面返回时不会重新加载数据。始终无条件重新加载。`import` 和 `question-editor` 可以用 `if (!this.data.bankId)` 守卫（不同场景：它们只取初始化参数，不依赖可变的 storage 数据）。

### `TextDecoder` 真机不可用
某些真机设备不支持 `TextDecoder` (WeChat lib < 3.x)。改用手动 `decodeUTF8()` 实现（`utils/docx-parser.js` 中已封装）。

### pako-inflate.min.js 真机冲突
pako v1 的 UMD 内部模块系统在真机上会与微信的 `require` 冲突，报 `not node js file system`。修复方式：将内部 `d` 和 `i` 的 `require` 捕获改为 `null`（已修复：`for(var d=null,` 和 `var i=null;`）。

### 真机调试 `/saaa_config.json` 报错
`Error: not node js file system!path:/saaa_config.json` 是**微信开发者工具/真机调试的已知 bug**（2025-2026 年社区大量报告），与业务代码无关，可安全忽略。仅真机调试出现，普通预览不报。

### 导入去重逻辑
`pages/import/import.js` 导入题目时按题干(stem) trim 后去重，重复题干跳过（不覆盖），统计时分别显示成功/跳过数。

### 多选题判题
多选题答案用多字母字符串表示（如 `"BD"`），判题时双方先拆字符合并排序后比较（`practice.js:211`）。

## 项目配置
- `project.config.json`: `"editorSetting.tabSize": 2`, `"es6": false`, `"enhance": false`, `"swc": false`, `"disableSWC": true` — 不要开启 Babel 转译/增强编译/SWC 编译，否则会注入 `@babel/runtime`（项目无此模块，运行时报错）。lib 3.16.1 原生支持 ES6。
- `project.private.config.json` 会覆盖 `project.config.json`（如 `libVersion: "3.16.1"`），注意 `skylineRenderEnable: false`。
- `.gitignore` 忽略 `project.private.config.json`、`*.local`、`node_modules/`、`miniprogram_npm/`。
- `app.json` 启用 `"lazyCodeLoading": "requiredComponents"`。

## 工具模块
- `utils/docx-parser.js` — .docx 解析器（ZIP 解包 + pako inflate 解压 + XML 文本提取），依赖同目录下的 `pako-inflate.min.js`。导出 `extractDocxText(arrayBuffer)`
- `utils/question-parser.js` — 纯文本 → `{ questions, warnings }` 转换，支持判断/选择/填空/简答四种题型。**判断题型转为 `choice` 类型（选项 `['正确', '错误']`）。**使用全角→半角正则匹配，可处理 inline options 和跨行选项。导出 `parseQuestions(text)`
- `utils/pako-inflate.min.js` — pako v1 的 deflate 解压库（raw inflate 模式），已被手动修复真机兼容问题
- `utils/util.js` — `formatTime(date)` 工具函数

## 关键约束 (MVP)
1. 数据仅存本地，不考虑云开发/云函数/云数据库
2. 不引入排行榜、积分、用户系统
3. 核心闭环: 展示题目 → 选择答案 → 判断对错
