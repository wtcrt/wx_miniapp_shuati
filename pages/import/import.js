const STORAGE_KEY = 'questionBanks'
const { extractDocxText } = require('../../utils/docx-parser')
const { parseQuestions } = require('../../utils/question-parser')

let _pendingQuestions = []

Component({
  data: {
    statusBarHeight: 44,
    bankId: '',
    bankName: '',
    parsing: false,
    importedCount: 0,
    errorMsg: '',
    step: 'select',
    previewList: [],
    parseWarnings: [],
    parseStats: { total: 0, choice: 0, fill: 0, essay: 0, missingAnswer: 0 }
  },
  lifetimes: {
    attached() {
      try {
        this.setData({ statusBarHeight: wx.getSystemInfoSync().statusBarHeight || 44 })
      } catch (e) {}
      const pages = getCurrentPages()
      const page = pages[pages.length - 1]
      const bankId = page && page.options && page.options.bankId
      if (bankId) {
        this.setData({ bankId })
        const banks = wx.getStorageSync(STORAGE_KEY) || []
        const bank = banks.find(b => b.id === bankId)
        if (bank) this.setData({ bankName: bank.name })
      }
    }
  },
  pageLifetimes: {
    show() {
      if (!this.data.bankId) {
        const pages = getCurrentPages()
        const page = pages[pages.length - 1]
        const bankId = page && page.options && page.options.bankId
        if (bankId) {
          this.setData({ bankId })
          const banks = wx.getStorageSync(STORAGE_KEY) || []
          const bank = banks.find(b => b.id === bankId)
          if (bank) this.setData({ bankName: bank.name })
        }
      }
    }
  },
  methods: {
    onNavBack() {
      if (this.data.step === 'preview') {
        this.onCancelImport()
      } else {
        wx.navigateBack()
      }
    },
    onSelectFile() {
      wx.chooseMessageFile({
        count: 1,
        type: 'file',
        extension: ['docx'],
        success: (res) => {
          const file = res.tempFiles[0]
          if (!file.name.toLowerCase().endsWith('.docx')) {
            wx.showToast({ title: '请选择 .docx 文件', icon: 'none' })
            return
          }
          this.parseDocxFile(file.path)
        },
        fail: () => {
          wx.showToast({ title: '取消选择', icon: 'none' })
        }
      })
    },
    parseDocxFile(filePath) {
      this.setData({ parsing: true, importedCount: 0, errorMsg: '' })
      wx.showLoading({ title: '解析文件中...' })
      const loadingTimer = setTimeout(() => { try { wx.hideLoading() } catch (e) {} }, 15000)
      try {
        const fs = wx.getFileSystemManager()
        const arrayBuffer = fs.readFileSync(filePath)
        const text = extractDocxText(arrayBuffer)
        clearTimeout(loadingTimer)
        this.parseText(text)
      } catch (e) {
        clearTimeout(loadingTimer)
        try { wx.hideLoading() } catch (e2) {}
        this.setData({ parsing: false, errorMsg: '文件解析失败：' + (e.message || e) })
        wx.showToast({ title: '解析失败', icon: 'none' })
      }
    },
    parseText(text) {
      if (!text.trim()) {
        wx.hideLoading()
        this.setData({ parsing: false, errorMsg: '文件中未提取到文本内容' })
        wx.showToast({ title: '未提取到文本', icon: 'none' })
        return
      }
      try {
        const { questions, warnings } = parseQuestions(text)
        if (questions.length === 0) {
          wx.hideLoading()
          this.setData({ parsing: false, errorMsg: '未能从文本中识别出题目，请检查格式' })
          wx.showToast({ title: '未识别到题目', icon: 'none' })
          return
        }
        wx.hideLoading()
        this.showPreview(questions, warnings)
      } catch (e) {
        wx.hideLoading()
        this.setData({ parsing: false, errorMsg: '解析题目失败：' + (e.message || e) })
        wx.showToast({ title: '解析失败', icon: 'none' })
      }
    },
    showPreview(questions, warnings) {
      _pendingQuestions = questions
      const stats = { total: questions.length, choice: 0, fill: 0, essay: 0, missingAnswer: 0 }
      const previewList = questions.map(q => {
        const hasAnswer = !((q.type === 'choice' && !q.correctAnswer) || (q.type === 'fill' && (!q.fillAnswers || !q.fillAnswers.length || q.fillAnswers.every(a => !a.trim()))))
        if (q.type === 'choice') stats.choice++
        else if (q.type === 'fill') stats.fill++
        else if (q.type === 'essay') stats.essay++
        if (!hasAnswer) stats.missingAnswer++
        return {
          type: q.type,
          stemPreview: q.stem && q.stem.length > 32 ? q.stem.slice(0, 32) + '...' : (q.stem || ''),
          hasAnswer
        }
      })
      this.setData({
        parsing: false,
        step: 'preview',
        previewList,
        parseWarnings: warnings,
        parseStats: stats
      })
    },
    removeQuestion(e) {
      const idx = e.currentTarget.dataset.idx
      _pendingQuestions.splice(idx, 1)
      const questions = _pendingQuestions
      const stats = { total: questions.length, choice: 0, fill: 0, essay: 0, missingAnswer: 0 }
      const previewList = questions.map(q => {
        const hasAnswer = !((q.type === 'choice' && !q.correctAnswer) || (q.type === 'fill' && (!q.fillAnswers || !q.fillAnswers.length || q.fillAnswers.every(a => !a.trim()))))
        if (q.type === 'choice') stats.choice++
        else if (q.type === 'fill') stats.fill++
        else if (q.type === 'essay') stats.essay++
        if (!hasAnswer) stats.missingAnswer++
        return {
          type: q.type,
          stemPreview: q.stem && q.stem.length > 32 ? q.stem.slice(0, 32) + '...' : (q.stem || ''),
          hasAnswer
        }
      })
      this.setData({ previewList, parseStats: stats })
    },
    onConfirmImport() {
      const questions = _pendingQuestions
      if (!questions || !questions.length) return
      wx.showLoading({ title: '导入中...' })
      const banks = wx.getStorageSync(STORAGE_KEY) || []
      const bank = banks.find(b => b.id === this.data.bankId)
      if (!bank) {
        wx.hideLoading()
        wx.showToast({ title: '题库不存在', icon: 'none' })
        return
      }
      if (!bank.questions) bank.questions = []
      const existingStems = new Set(bank.questions.map(q => q.stem.trim()))
      const newQuestions = []
      for (const q of questions) {
        if (existingStems.has(q.stem.trim())) continue
        q.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
        q.createdAt = new Date().toLocaleDateString('zh-CN')
        newQuestions.push(q)
        existingStems.add(q.stem.trim())
      }
      bank.questions = newQuestions.concat(bank.questions)
      bank.questionCount = bank.questions.length
      wx.setStorageSync(STORAGE_KEY, banks)
      wx.hideLoading()
      const added = newQuestions.length
      const skipped = questions.length - added
      const msg = skipped > 0 ? `成功导入 ${added} 道题，跳过 ${skipped} 道重复题` : `成功导入 ${added} 道题`
      this.setData({ step: 'done', importedCount: added })
      wx.showToast({ title: msg, icon: 'success' })
      setTimeout(() => wx.navigateBack(), 1000)
    },
    onCancelImport() {
      _pendingQuestions = []
      this.setData({
        step: 'select',
        previewList: [],
        parseWarnings: [],
        parseStats: { total: 0, choice: 0, fill: 0, essay: 0, missingAnswer: 0 },
        errorMsg: ''
      })
    },
    onGoBack() {
      wx.navigateBack()
    }
  }
})
