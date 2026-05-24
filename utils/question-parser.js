function parseQuestions(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(l => l)
  const questions = []
  let current = null
  let optionLines = []
  let answerText = ''
  let explanationText = ''
  let collectingAnswer = false
  let collectingExplanation = false

  function finishQuestion() {
    if (!current) return

    if (current.type === 'choice' && optionLines.length > 0) {
      current.options = optionLines.map(o => o.text)
      current.correctAnswer = optionLines.find(o => o.selected)?.letter || ''
    }
    if (current.type === 'fill') {
      current.fillAnswers = answerText ? answerText.split(/[,，、]/).map(s => s.trim()).filter(Boolean) : []
    }
    if (current.type === 'essay') {
      current.referenceAnswer = answerText
    }
    current.explanation = explanationText

    if (current.stem) questions.push({ ...current })
  }

  for (const line of lines) {
    // Answer/explanation markers — capture and continue
    const ansMatch = line.match(/^(?:答案|Answer|正确)[：:]\s*(.+)/i)
    const refMatch = line.match(/^(?:参考|参考答案)[：:]\s*(.+)/i)
    const expMatch = line.match(/^(?:解析|解析|解释|说明|详解)[：:]\s*(.+)/i)

    if (ansMatch) {
      answerText = ansMatch[1].trim()
      continue
    }
    if (refMatch) {
      if (current && current.type === 'essay') answerText = refMatch[1].trim()
      continue
    }
    if (expMatch) {
      explanationText = expMatch[1].trim()
      continue
    }

    // Option lines: A. xxx, A) xxx, A、xxx
    const optMatchEast = line.match(/^([A-Da-d])[.、)）]\s*(.+)/)
    const optMatchWest = line.match(/^([A-Da-d])\.\s*(.+)/)
    const optMatch = optMatchEast || optMatchWest
    if (optMatch) {
      const letter = optMatch[1].toUpperCase()
      const text = optMatch[2].trim()

      // Check if this option is marked as answer (e.g. "A. 北京（正确答案）")
      const selected = /正确|答案|right|correct/i.test(text)
      const cleanText = text.replace(/[（(][^）)]*(正确|答案|right|correct)[^）)]*[）)]/gi, '').trim()

      optionLines.push({ letter, text: cleanText || text, selected })
      if (current) current.type = 'choice'
      continue
    }

    // New question start — numbered like "1." or "1、" or "1）" or "1)"
    const numMatch = line.match(/^(\d+)[.、)）]\s*(.*)/)
    const typeLabelMatch = line.match(/^##\s*(选择题|填空题|主观题|判断题|choice|fill|essay)/i)

    if (typeLabelMatch) {
      finishQuestion()
      current = { id: '', type: 'essay', stem: '', options: [], correctAnswer: '', fillAnswers: [], referenceAnswer: '', explanation: '', createdAt: '' }
      optionLines = []
      answerText = ''
      explanationText = ''
      const typeLabel = typeLabelMatch[1]
      if (/选择|choice/i.test(typeLabel)) current.type = 'choice'
      else if (/填空|fill/i.test(typeLabel)) current.type = 'fill'
      else current.type = 'essay'
      continue
    }

    if (numMatch) {
      finishQuestion()
      current = { id: '', type: 'essay', stem: '', options: [], correctAnswer: '', fillAnswers: [], referenceAnswer: '', explanation: '', createdAt: '' }
      optionLines = []
      answerText = ''
      explanationText = ''
      current.stem = numMatch[2].trim()
      // Detect type from stem
      if (/[（(]\s*[）)]|[__]{2,}|——+/g.test(current.stem)) {
        current.type = 'fill'
      }
      continue
    }

    // If we have a current question, check if this line continues the stem or could be an answer
    if (current) {
      if (collectingAnswer) {
        answerText = (answerText + ' ' + line).trim()
        continue
      }
      if (collectingExplanation) {
        explanationText = (explanationText + ' ' + line).trim()
        continue
      }
      current.stem = (current.stem + ' ' + line).trim()
    }
  }

  finishQuestion()
  return questions
}

module.exports = { parseQuestions }
