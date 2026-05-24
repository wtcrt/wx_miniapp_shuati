const STORAGE_KEY = 'questionBanks'

Component({
  data: {
    statusBarHeight: 44,
    bankId: '',
    questions: [],
    currentIndex: 0,
    userAnswer: '',
    userFillAnswers: [],
    userEssayAnswer: '',
    answered: false,
    isCorrect: false,
    finished: false,
    correctCount: 0,
    wrongCount: 0,
    typeLabel: '',
    typeIcon: '',
    optionStates: [],
    fillStates: [],
    showResultBanner: false,
    resultBannerText: '',
    resultBannerClass: '',
    nextBtnText: '下一题',
    resultPercent: 0,
    resultIcon: '',
    resultTitle: ''
  },
  lifetimes: {
    attached() {
      try {
        this.setData({ statusBarHeight: wx.getSystemInfoSync().statusBarHeight || 44 })
      } catch (e) {}
      const pages = getCurrentPages()
      const page = pages[pages.length - 1]
      const bankId = page && page.options && page.options.bankId
      if (bankId) this.loadQuestions(bankId)
    }
  },
  pageLifetimes: {
    show() {
      if (!this.data.bankId) {
        const pages = getCurrentPages()
        const page = pages[pages.length - 1]
        const bankId = page && page.options && page.options.bankId
        if (bankId) this.loadQuestions(bankId)
      }
    }
  },
  methods: {
    loadQuestions(bankId) {
      const banks = wx.getStorageSync(STORAGE_KEY) || []
      const bank = banks.find(b => b.id === bankId)
      if (!bank || !bank.questions || !bank.questions.length) {
        wx.showToast({ title: '题库为空', icon: 'none' })
        setTimeout(() => wx.navigateBack(), 500)
        return
      }
      this.setData({ bankId, questions: bank.questions, currentIndex: 0, correctCount: 0, wrongCount: 0 })
      this.resetAnswerState()
    },
    refreshDisplay() {
      const q = this.data.questions[this.data.currentIndex]
      if (!q) return
      const typeMap = { choice: ['📝', '选择题'], fill: ['✏️', '填空题'], essay: ['📄', '主观题'] }
      const [typeIcon, typeLabel] = typeMap[q.type] || ['❓', '未知']

      let optionStates = []
      if (q.type === 'choice') {
        const letters = ['A', 'B', 'C', 'D']
        optionStates = q.options.map((text, idx) => {
          const letter = letters[idx]
          let cls = '', mark = '', markCls = ''
          if (this.data.answered) {
            if (q.correctAnswer === letter) { cls = 'option-correct'; mark = '✓' }
            else if (this.data.userAnswer === letter) { cls = 'option-wrong'; mark = '✗'; markCls = 'wrong' }
            else { cls = 'option-dimmed' }
          } else if (this.data.userAnswer === letter) {
            cls = 'option-selected'
          }
          return { letter, text, cls, mark, markCls }
        })
      }

      let fillStates = []
      if (q.type === 'fill') {
        fillStates = q.fillAnswers.map((answer, idx) => {
          const userVal = this.data.userFillAnswers[idx] || ''
          let inputCls = '', showCorrect = false
          if (this.data.answered) {
            if (userVal.trim().toLowerCase() === answer.trim().toLowerCase()) { inputCls = 'input-correct' }
            else { inputCls = 'input-wrong'; showCorrect = true }
          }
          return { value: userVal, inputCls, showCorrect, correctAnswer: answer }
        })
      }

      const nextBtnText = this.data.currentIndex + 1 >= this.data.questions.length ? '查看结果' : '下一题'
      let showResultBanner = this.data.answered
      let resultBannerText = ''
      let resultBannerClass = ''
      if (this.data.answered) {
        resultBannerText = this.data.isCorrect ? '✓ 回答正确！' : '✗ 回答错误'
        resultBannerClass = this.data.isCorrect ? 'correct' : 'wrong'
      }

      this.setData({ typeIcon, typeLabel, optionStates, fillStates, nextBtnText, showResultBanner, resultBannerText, resultBannerClass })
    },
    resetAnswerState() {
      this.setData({ userAnswer: '', userFillAnswers: [], userEssayAnswer: '', answered: false, isCorrect: false })
      this.refreshDisplay()
    },
    onNavBack() {
      wx.navigateBack()
    },
    onChoiceSelect(e) {
      if (this.data.answered) return
      this.setData({ userAnswer: e.currentTarget.dataset.value })
      this.refreshDisplay()
    },
    onFillInput(e) {
      const key = `userFillAnswers[${e.currentTarget.dataset.idx}]`
      this.setData({ [key]: e.detail.value })
    },
    onEssayInput(e) {
      this.setData({ userEssayAnswer: e.detail.value })
    },
    onConfirm() {
      const q = this.data.questions[this.data.currentIndex]
      if (!q) return
      let correct = false

      if (q.type === 'choice') {
        if (!this.data.userAnswer) { wx.showToast({ title: '请选择一个选项', icon: 'none' }); return }
        correct = this.data.userAnswer === q.correctAnswer
      } else if (q.type === 'fill') {
        if (!this.data.userFillAnswers.some(a => a && a.trim())) { wx.showToast({ title: '请填写答案', icon: 'none' }); return }
        const expected = q.fillAnswers.map(a => a.trim().toLowerCase())
        const given = this.data.userFillAnswers.map(a => (a || '').trim().toLowerCase())
        correct = expected.every((a, i) => a === given[i])
      } else if (q.type === 'essay') {
        if (!this.data.userEssayAnswer.trim()) { wx.showToast({ title: '请填写答案', icon: 'none' }); return }
        correct = true
      }

      if (correct) {
        this.setData({ answered: true, isCorrect: true, correctCount: this.data.correctCount + 1 })
      } else {
        this.setData({ answered: true, isCorrect: false, wrongCount: this.data.wrongCount + 1 })
      }
      this.refreshDisplay()
    },
    onNext() {
      if (this.data.currentIndex + 1 >= this.data.questions.length) {
        this.showResults()
        return
      }
      this.setData({ currentIndex: this.data.currentIndex + 1 })
      this.resetAnswerState()
    },
    showResults() {
      const total = this.data.questions.length
      const correct = this.data.correctCount
      const banks = wx.getStorageSync(STORAGE_KEY) || []
      const bank = banks.find(b => b.id === this.data.bankId)
      if (bank) {
        bank.lastPracticedAt = new Date().toLocaleDateString('zh-CN')
        wx.setStorageSync(STORAGE_KEY, banks)
      }
      this.setData({
        finished: true,
        resultPercent: total > 0 ? Math.round(correct / total * 100) : 0,
        resultIcon: correct === total ? '🎉' : '💪',
        resultTitle: correct === total ? '全部正确！' : '练习完成'
      })
    },
    onGoHome() {
      wx.reLaunch({ url: '/pages/index/index' })
    },
    onRetry() {
      this.setData({ currentIndex: 0, finished: false, correctCount: 0, wrongCount: 0 })
      this.resetAnswerState()
    }
  }
})
