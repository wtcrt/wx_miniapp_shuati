const STORAGE_KEY = 'questionBanks'

Component({
  data: {
    statusBarHeight: 44,
    bankId: '',
    editQid: '',
    type: 'choice',
    stem: '',
    options: ['', '', '', ''],
    correctAnswer: '',
    fillAnswers: [''],
    referenceAnswer: '',
    explanation: '',
    isEdit: false,
    letters: ['A', 'B', 'C', 'D']
  },
  lifetimes: {
    attached() {
      try {
        this.setData({ statusBarHeight: wx.getSystemInfoSync().statusBarHeight || 44 })
      } catch (e) {}
      const pages = getCurrentPages()
      const page = pages[pages.length - 1]
      const bankId = page && page.options && page.options.bankId
      const qid = page && page.options && page.options.qid
      if (bankId) {
        this.setData({ bankId })
        if (qid) {
          this.loadQuestion(bankId, qid)
        }
      }
    }
  },
  pageLifetimes: {
    show() {
      if (!this.data.bankId) {
        const pages = getCurrentPages()
        const page = pages[pages.length - 1]
        const bankId = page && page.options && page.options.bankId
        const qid = page && page.options && page.options.qid
        if (bankId) {
          this.setData({ bankId })
          if (qid) {
            this.loadQuestion(bankId, qid)
          }
        }
      }
    }
  },
  methods: {
    loadQuestion(bankId, qid) {
      const banks = wx.getStorageSync(STORAGE_KEY) || []
      const bank = banks.find(b => b.id === bankId)
      if (!bank) return
      const q = (bank.questions || []).find(q => q.id === qid)
      if (!q) return
      this.setData({
        isEdit: true,
        editQid: qid,
        type: q.type,
        stem: q.stem,
        options: q.options || ['', '', '', ''],
        correctAnswer: q.correctAnswer || '',
        fillAnswers: q.fillAnswers || [''],
        referenceAnswer: q.referenceAnswer || '',
        explanation: q.explanation || ''
      })
    },
    onNavBack() {
      wx.navigateBack()
    },
    onTypeSelect(e) {
      this.setData({ type: e.currentTarget.dataset.type })
    },
    onStemInput(e) {
      this.setData({ stem: e.detail.value })
    },
    onOptionInput(e) {
      const key = `options[${e.currentTarget.dataset.idx}]`
      this.setData({ [key]: e.detail.value })
    },
    onCorrectAnswerChange(e) {
      this.setData({ correctAnswer: e.currentTarget.dataset.value })
    },
    onFillAnswerInput(e) {
      const key = `fillAnswers[${e.currentTarget.dataset.idx}]`
      this.setData({ [key]: e.detail.value })
    },
    onAddFillBlank() {
      this.setData({ fillAnswers: [...this.data.fillAnswers, ''] })
    },
    onRemoveFillBlank() {
      if (this.data.fillAnswers.length > 1) {
        this.setData({ fillAnswers: this.data.fillAnswers.slice(0, -1) })
      }
    },
    onReferenceInput(e) {
      this.setData({ referenceAnswer: e.detail.value })
    },
    onExplanationInput(e) {
      this.setData({ explanation: e.detail.value })
    },
    onSave() {
      const { bankId, editQid, isEdit, type, stem, options, correctAnswer, fillAnswers, referenceAnswer, explanation } = this.data

      if (!stem.trim()) {
        wx.showToast({ title: '请输入题干', icon: 'none' })
        return
      }
      if (type === 'choice') {
        if (options.filter(o => o.trim()).length < 2) {
          wx.showToast({ title: '至少填写2个选项', icon: 'none' })
          return
        }
        if (!correctAnswer) {
          wx.showToast({ title: '请选择正确答案', icon: 'none' })
          return
        }
      }
      if (type === 'fill' && !fillAnswers.some(a => a.trim())) {
        wx.showToast({ title: '请填写填空答案', icon: 'none' })
        return
      }

      const banks = wx.getStorageSync(STORAGE_KEY) || []
      const bank = banks.find(b => b.id === bankId)
      if (!bank) {
        wx.showToast({ title: '题库不存在', icon: 'none' })
        return
      }
      if (!bank.questions) bank.questions = []

      const question = {
        id: editQid || Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        type,
        stem: stem.trim(),
        options: type === 'choice' ? options : [],
        correctAnswer: type === 'choice' ? correctAnswer : '',
        fillAnswers: type === 'fill' ? fillAnswers.filter(a => a.trim()) : [],
        referenceAnswer: type === 'essay' ? referenceAnswer.trim() : '',
        explanation: explanation.trim(),
        createdAt: new Date().toLocaleDateString('zh-CN')
      }

      if (isEdit) {
        const idx = bank.questions.findIndex(q => q.id === editQid)
        if (idx !== -1) bank.questions[idx] = question
      } else {
        bank.questions.unshift(question)
      }
      bank.questionCount = bank.questions.length
      wx.setStorageSync(STORAGE_KEY, banks)
      wx.showToast({ title: '保存成功', icon: 'success' })
      setTimeout(() => wx.navigateBack(), 300)
    }
  }
})
