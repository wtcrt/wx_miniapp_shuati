# 刷题小程序开发规范

## 技术栈
- **框架**: 微信小程序原生框架 (Component-based)
- **渲染器**: WebView (默认)
- **导航**: `navigationStyle: "custom"` — 页面内自定义导航栏
- **数据**: 全部通过 `wx.getStorageSync` / `wx.setStorageSync` 存储本地 (key: `'questionBanks'`)，暂未接入云开发
- **无构建/测试/包管理** — 原生小程序工程，无 npm scripts、无 test framework

## 页面路由 (`app.json` 中注册)

| 路径 | 功能 |
|---|---|
| `pages/index/index` | 首页 — 题库列表、新建题库 |
| `pages/bank-detail/bank-detail` | 题库详情 — 题目列表、增删改、开始练习 |
| `pages/question-editor/question-editor` | 题目编辑 — 支持 choice / fill / essay 三种题型 |
| `pages/practice/practice` | 刷题练习 — 答题、判题、结果展示 |
| `pages/import/import` | 导入题目 — 选择 .docx 文件自动解析为题目 |
| `pages/logs/logs` | 启动日志 |

## 数据模型

```
questionBanks: Bank[]   (localStorage)
  Bank {
    id: string,
    name: string,
    questionCount: number,
    createdAt: string,
    lastPracticedAt: string | null,
    questions: Question[]
  }
  Question {
    id: string,
    type: "choice" | "fill" | "essay",
    stem: string,
    options: string[],          // choice only, 4 items
    correctAnswer: string,      // choice only, "A"|"B"|"C"|"D"
    fillAnswers: string[],      // fill only
    referenceAnswer: string,    // essay only
    explanation: string,
    createdAt: string
  }
```

## 代码规范
- 所有页面/组件使用 `Component({...})` 而非 `Page({...})`
- 获取页面参数通过 `getCurrentPages()` 读取 `page.options`
- 状态栏高度通过 `wx.getSystemInfoSync().statusBarHeight` 获取
- 不需要注释，保持代码简洁

## 工具模块
- `utils/docx-parser.js` — 自包含的 .docx 解析器（ZIP 解包 + inflate 解压 + XML 文本提取），无外部依赖
- `utils/question-parser.js` — 纯文本 → Question[] 转换，支持识别编号/选项/答案标记

## 关键约束 (MVP)
1. 数据仅存本地，不考虑云开发/云函数/云数据库
2. 不引入排行榜、积分、用户系统等复杂功能
3. 核心闭环: 展示题目 → 选择答案 → 判断对错
