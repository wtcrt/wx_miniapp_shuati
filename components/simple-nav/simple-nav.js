Component({
  properties: {
    title: { type: String, value: '' },
    showBack: { type: Boolean, value: false },
    color: { type: String, value: '#1a1a1a' },
    background: { type: String, value: '#ffffff' }
  },
  data: {
    statusBarHeight: 44
  },
  lifetimes: {
    attached() {
      try {
        const sys = wx.getSystemInfoSync()
        this.setData({ statusBarHeight: sys.statusBarHeight || 44 })
      } catch (e) {
        this.setData({ statusBarHeight: 44 })
      }
    }
  },
  methods: {
    onBack() {
      wx.navigateBack()
    }
  }
})
