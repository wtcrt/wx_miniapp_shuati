const STORAGE_KEY = 'questionBanks'
const TYPE_CFG = { choice: ['📝', '选择题'], fill: ['✏️', '填空题'], essay: ['📄', '主观题'] }

Component({
  data: {
    statusBarHeight: 44,
    bank: null,
    questions: []
  },
  lifetimes: {
    attached() {
      try {
        this.setData({ statusBarHeight: wx.getSystemInfoSync().statusBarHeight || 44 })
      } catch (e) {}
      const pages = getCurrentPages()
      const page = pages[pages.length - 1]
      if (page && page.options && page.options.id) this.loadBank(page.options.id)
    }
  },
  pageLifetimes: {
    show() {
      if (!this.data.bank) {
        const pages = getCurrentPages()
        const page = pages[pages.length - 1]
        if (page && page.options && page.options.id) this.loadBank(page.options.id)
      }
    }
  },
  methods: {
    loadBank(id) {
      const banks = wx.getStorageSync(STORAGE_KEY) || []
      const bank = banks.find(b => b.id === id)
      if (bank) {
        const questions = (bank.questions || []).map(q => ({
          ...q,
          _badge: (TYPE_CFG[q.type] || ['❓', '未知']).join(' '),
          _stemPreview: q.stem.length > 40 ? q.stem.slice(0, 40) + '...' : q.stem
        }))
        let choiceCount = 0, fillCount = 0, essayCount = 0
        questions.forEach(q => {
          if (q.type === 'choice') choiceCount++
          else if (q.type === 'fill') fillCount++
          else if (q.type === 'essay') essayCount++
        })
        this.setData({ bank, questions, choiceCount, fillCount, essayCount })
      } else {
        wx.showToast({ title: '题库不存在', icon: 'none' })
        setTimeout(() => wx.navigateBack(), 500)
      }
    },
    onNavBack() {
      wx.navigateBack()
    },
    onAddQuestion() {
      wx.navigateTo({
        url: `/pages/question-editor/question-editor?bankId=${this.data.bank.id}`
      })
    },
    onEditQuestion(e) {
      wx.navigateTo({
        url: `/pages/question-editor/question-editor?bankId=${this.data.bank.id}&qid=${e.currentTarget.dataset.id}`
      })
    },
    onDeleteQuestion(e) {
      wx.showModal({
        title: '确认删除',
        content: '删除后无法恢复',
        success: (res) => {
          if (res.confirm) {
            const banks = wx.getStorageSync(STORAGE_KEY) || []
            const bank = banks.find(b => b.id === this.data.bank.id)
            if (bank) {
              bank.questions = (bank.questions || []).filter(q => q.id !== e.currentTarget.dataset.id)
              bank.questionCount = bank.questions.length
              wx.setStorageSync(STORAGE_KEY, banks)
              this.loadBank(this.data.bank.id)
              wx.showToast({ title: '已删除', icon: 'success' })
            }
          }
        }
      })
    },
    onImport() {
      if (!this.data.bank) return
      wx.navigateTo({
        url: `/pages/import/import?bankId=${this.data.bank.id}`
      })
    },
    onStartPractice() {
      if (!this.data.questions.length) {
        wx.showToast({ title: '题库为空', icon: 'none' })
        return
      }
      wx.navigateTo({
        url: `/pages/practice/practice?bankId=${this.data.bank.id}`
      })
    }
  }
})
