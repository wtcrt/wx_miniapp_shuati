const STORAGE_KEY = 'questionBanks'
const TYPE_CFG = { choice: ['📝', '选择题'], fill: ['✏️', '填空题'], essay: ['📄', '主观题'] }

Component({
  data: {
    statusBarHeight: 44,
    bank: null,
    questions: [],
    _allQuestions: [],
    searchKeyword: '',
    filteredCount: 0,
    selectedTypes: [],
    isChoiceActive: false,
    isFillActive: false,
    isEssayActive: false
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
        this.setData({ bank, questions, _allQuestions: questions, choiceCount, fillCount, essayCount, selectedTypes: [], searchKeyword: '', filteredCount: questions.length, isChoiceActive: false, isFillActive: false, isEssayActive: false })
      } else {
        wx.showToast({ title: '题库不存在', icon: 'none' })
        setTimeout(() => wx.navigateBack(), 500)
      }
    },
    onTypeFilter(e) {
      const type = e.currentTarget.dataset.type
      let types
      if (!type) {
        types = []
      } else if (this.data.selectedTypes.length === 1 && this.data.selectedTypes[0] === type) {
        types = []
      } else {
        types = [type]
      }
      this.data.selectedTypes = types
      this.setData({
        selectedTypes: types,
        isChoiceActive: types.indexOf('choice') >= 0,
        isFillActive: types.indexOf('fill') >= 0,
        isEssayActive: types.indexOf('essay') >= 0
      })
      this.applyFilters()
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
              const delId = e.currentTarget.dataset.id
              bank.questions = (bank.questions || []).filter(q => q.id !== delId)
              bank.wrongQuestionIds = (bank.wrongQuestionIds || []).filter(id => id !== delId)
              bank.questionCount = bank.questions.length
              wx.setStorageSync(STORAGE_KEY, banks)
              this.loadBank(this.data.bank.id)
              wx.showToast({ title: '已删除', icon: 'success' })
            }
          }
        }
      })
    },
    applyFilters() {
      const all = this.data._allQuestions
      const types = this.data.selectedTypes
      const keyword = this.data.searchKeyword
      let filtered = types.length ? all.filter(q => types.includes(q.type)) : all
      if (keyword) {
        const kw = keyword.toLowerCase()
        filtered = filtered.filter(q => {
          if (q.stem.toLowerCase().includes(kw)) return true
          if (q.type === 'choice') {
            if ((q.correctAnswer || '').toLowerCase().includes(kw)) return true
            if (q.options.some(o => o.toLowerCase().includes(kw))) return true
          }
          if (q.type === 'fill' && q.fillAnswers.some(a => a.toLowerCase().includes(kw))) return true
          if (q.type === 'essay' && (q.referenceAnswer || '').toLowerCase().includes(kw)) return true
          return false
        })
      }
      this.setData({ questions: filtered, filteredCount: filtered.length })
    },
    onSearchInput(e) {
      this.data.searchKeyword = e.detail.value
      this.setData({ searchKeyword: e.detail.value })
      this.applyFilters()
    },
    onSearchClear() {
      this.data.searchKeyword = ''
      this.setData({ searchKeyword: '', filteredCount: 0 })
      this.applyFilters()
    },
    onImport() {
      if (!this.data.bank) return
      wx.navigateTo({
        url: `/pages/import/import?bankId=${this.data.bank.id}`
      })
    },
    _practiceUrl(mode) {
      const filtered = this.data.questions
      if (!filtered.length) {
        wx.showToast({ title: '题库为空', icon: 'none' })
        return ''
      }
      let url = `/pages/practice/practice?bankId=${this.data.bank.id}`
      if (mode) url += '&mode=' + mode
      const types = this.data.selectedTypes
      if (types.length) url += '&types=' + types.join(',')
      return url
    },
    onStartPractice() {
      const url = this._practiceUrl('')
      if (url) wx.navigateTo({ url })
    },
    onRandomPractice() {
      const url = this._practiceUrl('random')
      if (url) wx.navigateTo({ url })
    }
  }
})
