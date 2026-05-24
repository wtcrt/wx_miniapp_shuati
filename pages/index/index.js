const STORAGE_KEY = 'questionBanks'

Component({
  data: {
    statusBarHeight: 44,
    activeTab: 'practice',
    banks: [],
    wrongList: [],
    totalWrongCount: 0,
    swipedId: null
  },
  lifetimes: {
    attached() {
      this._touchStartX = 0
      try {
        this.setData({ statusBarHeight: wx.getSystemInfoSync().statusBarHeight || 44 })
      } catch (e) {}
      this.loadBanks()
    }
  },
  pageLifetimes: {
    show() {
      this.loadBanks()
    }
  },
  methods: {
    onTouchStart(e) {
      this._touchStartX = e.touches[0].clientX
    },
    onTouchMove(e) {
      const dx = e.touches[0].clientX - this._touchStartX
      const card = e.currentTarget
      if (card) {
        card.style = dx < 0 ? 'transform: translateX(' + Math.max(dx, -140) + 'px)' : ''
      }
    },
    onTouchEnd(e) {
      const dx = e.changedTouches[0].clientX - this._touchStartX
      const id = e.currentTarget.dataset.id
      if (dx < -60) {
        this.setData({ swipedId: id })
      } else {
        this.setData({ swipedId: null })
      }
    },
    loadBanks() {
      const banks = wx.getStorageSync(STORAGE_KEY) || []
      const enriched = banks.map(b => ({
        ...b,
        _wrongCount: (b.wrongQuestionIds || []).length
      }))
      this.setData({ banks: enriched })
      this.loadWrongList(enriched)
    },
    loadWrongList(banks) {
      const wrongList = banks
        .filter(b => (b.wrongQuestionIds || []).length > 0)
        .map(b => {
          const ids = b.wrongQuestionIds || []
          const questions = (b.questions || []).filter(q => ids.includes(q.id))
          return { bankId: b.id, bankName: b.name, questions }
        })
      const totalWrongCount = wrongList.reduce((s, w) => s + w.questions.length, 0)
      this.setData({ wrongList, totalWrongCount })
    },
    onTabSwitch(e) {
      this.setData({ activeTab: e.currentTarget.dataset.tab, swipedId: null })
    },
    onBankTap(e) {
      wx.navigateTo({
        url: `/pages/bank-detail/bank-detail?id=${e.currentTarget.dataset.id}`
      })
    },
    onWrongBankTap(e) {
      const bankId = e.currentTarget.dataset.bankid
      const bank = this.data.wrongList.find(w => w.bankId === bankId)
      if (!bank || !bank.questions.length) return
      wx.navigateTo({
        url: `/pages/practice/practice?bankId=${bankId}&mode=wrong`
      })
    },
    onPracticeWrong() {
      if (!this.data.totalWrongCount) {
        wx.showToast({ title: '没有错题', icon: 'none' })
        return
      }
      wx.navigateTo({
        url: `/pages/practice/practice?bankId=__all__&mode=wrong`
      })
    },
    onAddBank() {
      wx.showModal({
        title: '新建题库',
        content: '请输入题库名称',
        editable: true,
        placeholderText: '例如：科目一、英语四级词汇',
        success: (res) => {
          if (res.confirm && res.content) {
            this.createBank(res.content.trim())
          }
        }
      })
    },
    createBank(name) {
      const banks = wx.getStorageSync(STORAGE_KEY) || []
      banks.unshift({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        name,
        questionCount: 0,
        createdAt: new Date().toLocaleDateString('zh-CN'),
        lastPracticedAt: null,
        wrongQuestionIds: []
      })
      wx.setStorageSync(STORAGE_KEY, banks)
      this.loadBanks()
      wx.showToast({ title: '创建成功', icon: 'success' })
    },
    onDismissSwipe() {
      this.setData({ swipedId: null })
    },
    onDeleteBank(e) {
      const id = e.currentTarget.dataset.id
      const bank = this.data.banks.find(b => b.id === id)
      if (!bank) return
      wx.showModal({
        title: '删除题库',
        content: '确认删除「' + bank.name + '」吗？删除后无法恢复。',
        success: (res) => {
          if (res.confirm) {
            const banks = wx.getStorageSync(STORAGE_KEY) || []
            const updated = banks.filter(b => b.id !== id)
            wx.setStorageSync(STORAGE_KEY, updated)
            this.setData({ swipedId: null })
            this.loadBanks()
            wx.showToast({ title: '已删除', icon: 'success' })
          }
        }
      })
    }
  }
})