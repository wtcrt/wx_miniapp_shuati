const STORAGE_KEY = 'questionBanks'

Component({
  data: {
    statusBarHeight: 44,
    banks: []
  },
  lifetimes: {
    attached() {
      try {
        this.setData({ statusBarHeight: wx.getSystemInfoSync().statusBarHeight || 44 })
      } catch (e) {}
      this.loadBanks()
    }
  },
  methods: {
    loadBanks() {
      const banks = wx.getStorageSync(STORAGE_KEY) || []
      this.setData({ banks })
    },
    onBankTap(e) {
      wx.navigateTo({
        url: `/pages/bank-detail/bank-detail?id=${e.currentTarget.dataset.id}`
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
        lastPracticedAt: null
      })
      wx.setStorageSync(STORAGE_KEY, banks)
      this.loadBanks()
      wx.showToast({ title: '创建成功', icon: 'success' })
    }
  }
})
