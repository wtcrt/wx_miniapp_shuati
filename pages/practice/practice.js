const STORAGE_KEY = 'questionBanks'

function getBank(id) {
  const banks = wx.getStorageSync('questionBanks') || []
  return { banks, bank: banks.find(b => b.id === id) }
}

function saveBank(banks) {
  wx.setStorageSync('questionBanks', banks)
}

function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

Component({
    data: {
    statusBarHeight: 44,
    bankId: '',
    randomMode: false,
    _title: '刷题练习',
    _bankMap: {},
    questions: [],
    currentIndex: 0,
    userAnswer: '',
    userAnswers: [],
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
      const mode = page && page.options && page.options.mode
      const types = page && page.options && page.options.types
      if (bankId) this.loadQuestions(bankId, mode, types)
    }
  },
  pageLifetimes: {
    show() {
      const pages = getCurrentPages()
      const page = pages[pages.length - 1]
      const bankId = page && page.options && page.options.bankId
      const mode = page && page.options && page.options.mode
      const types = page && page.options && page.options.types
      if (bankId && bankId !== this.data.bankId) this.loadQuestions(bankId, mode, types)
    }
  },
  methods: {
    loadQuestions(bankId, mode, typesStr) {
      const typeFilter = typesStr ? typesStr.split(',') : []
      const { banks } = getBank()
      let questions = []
      if (mode === 'wrong') {
        const bankMap = {}
        if (bankId === '__all__') {
          banks.forEach(b => {
            const ids = b.wrongQuestionIds || []
            ;(b.questions || []).forEach(q => {
              if (ids.includes(q.id)) { questions.push(q); bankMap[q.id] = b.id }
            })
          })
        } else {
          const bank = banks.find(b => b.id === bankId)
          if (bank) {
            const ids = bank.wrongQuestionIds || []
            ;(bank.questions || []).forEach(q => {
              if (ids.includes(q.id)) { questions.push(q); bankMap[q.id] = bankId }
            })
          }
        }
        if (typeFilter.length) questions = questions.filter(q => typeFilter.includes(q.type))
        if (!questions.length) {
          wx.showToast({ title: '没有错题', icon: 'none' })
          setTimeout(() => wx.navigateBack(), 500)
          return
        }
        this.setData({ bankId, randomMode: true, _title: '错题练习', _bankMap: bankMap, questions: shuffle(questions), currentIndex: 0, correctCount: 0, wrongCount: 0 })
        this.resetAnswerState()
        return
      }
      const { bank } = getBank(bankId)
      if (!bank || !bank.questions || !bank.questions.length) {
        wx.showToast({ title: '题库为空', icon: 'none' })
        setTimeout(() => wx.navigateBack(), 500)
        return
      }
      const randomMode = mode === 'random'
      questions = randomMode ? shuffle(bank.questions) : bank.questions.slice()
      if (typeFilter.length) questions = questions.filter(q => typeFilter.includes(q.type))
      if (!questions.length) {
        wx.showToast({ title: '该题型暂无题目', icon: 'none' })
        setTimeout(() => wx.navigateBack(), 500)
        return
      }
      this.setData({ bankId, randomMode, questions, currentIndex: 0, correctCount: 0, wrongCount: 0 })
      this.resetAnswerState()
    },
    refreshDisplay() {
      const q = this.data.questions[this.data.currentIndex]
      if (!q) return
      const typeMap = { choice: ['📝', '选择题'], fill: ['✏️', '填空题'], essay: ['📄', '主观题'] }
      let [typeIcon, typeLabel] = typeMap[q.type] || ['❓', '未知']
      if (q.type === 'choice' && (q.correctAnswer || '').length > 1) typeLabel = '多选题'

      let optionStates = []
      if (q.type === 'choice') {
        const letters = ['A', 'B', 'C', 'D']
        const multi = (q.correctAnswer || '').length > 1
        const selected = this.data.userAnswers.length ? this.data.userAnswers : (this.data.userAnswer ? [this.data.userAnswer] : [])
        optionStates = q.options.map((text, idx) => {
          const letter = letters[idx]
          let cls = '', mark = '', markCls = ''
          if (this.data.answered) {
            if ((q.correctAnswer || '').includes(letter)) { cls = 'option-correct'; mark = '✓' }
            else if (selected.includes(letter)) { cls = 'option-wrong'; mark = '✗'; markCls = 'wrong' }
            else { cls = 'option-dimmed' }
          } else if (selected.includes(letter)) {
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
      this.setData({ userAnswer: '', userAnswers: [], userFillAnswers: [], userEssayAnswer: '', answered: false, isCorrect: false })
      this.refreshDisplay()
    },
    onNavBack() {
      wx.navigateBack()
    },
    onChoiceSelect(e) {
      if (this.data.answered) return
      const letter = e.currentTarget.dataset.value
      const q = this.data.questions[this.data.currentIndex]
      if ((q.correctAnswer || '').length > 1) {
        const arr = [...this.data.userAnswers]
        const idx = arr.indexOf(letter)
        if (idx >= 0) arr.splice(idx, 1); else arr.push(letter)
        this.setData({ userAnswers: arr, userAnswer: '' })
      } else {
        this.setData({ userAnswers: [], userAnswer: letter })
      }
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
        const multi = (q.correctAnswer || '').length > 1
        const selected = multi ? this.data.userAnswers : (this.data.userAnswer ? [this.data.userAnswer] : [])
        if (!selected.length) { wx.showToast({ title: '请选择一个选项', icon: 'none' }); return }
        correct = selected.sort().join('') === (q.correctAnswer || '').split('').sort().join('')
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
        this.removeWrongId(q.id)
      } else {
        this.setData({ answered: true, isCorrect: false, wrongCount: this.data.wrongCount + 1 })
        this.addWrongId(q.id)
      }
      this.refreshDisplay()
    },
    addWrongId(qId) {
      const actualBankId = this.data._bankMap[qId] || this.data.bankId
      const { banks, bank } = getBank(actualBankId)
      if (!bank) return
      const ids = bank.wrongQuestionIds || []
      if (!ids.includes(qId)) ids.push(qId)
      bank.wrongQuestionIds = ids
      saveBank(banks)
    },
    removeWrongId(qId) {
      const actualBankId = this.data._bankMap[qId] || this.data.bankId
      const { banks, bank } = getBank(actualBankId)
      if (!bank) return
      const ids = (bank.wrongQuestionIds || []).filter(id => id !== qId)
      bank.wrongQuestionIds = ids
      saveBank(banks)
    },
    onSkip() {
      if (this.data.currentIndex + 1 >= this.data.questions.length) {
        this.showResults()
        return
      }
      this.setData({ currentIndex: this.data.currentIndex + 1 })
      this.resetAnswerState()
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
      const qs = this.data.randomMode ? shuffle(this.data.questions) : this.data.questions
      this.setData({ questions: qs, currentIndex: 0, finished: false, correctCount: 0, wrongCount: 0 })
      this.resetAnswerState()
    }
  }
})
