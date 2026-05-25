function parseQuestions(text) {
  text = text.replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\u3002/g, '.')
    .replace(/[\u3001\uFF0C]/g, ',')

  const questions = []
  const lines = text.split('\n').map(l => l.trim()).filter(l => l)

  let currentSection = ''
  let current = null
  let optionLines = []

  function finishQuestion() {
    if (!current || !current.stem) return

    if (current.type === 'choice' && optionLines.length >= 2) {
      current.options = optionLines.map(o => o.text)
      if (!current.correctAnswer) {
        const found = optionLines.find(o => o.selected)
        if (found) current.correctAnswer = found.letter
      }
    } else if (current.type === 'choice') {
      let parts = current.stem.split(/\s+(?=[A-Z],)/)
      if (parts.length < 5) {
        parts = current.stem.split(/\s+(?=[A-Z])/)
      }
      if (parts.length >= 5) {
        current.options = parts.slice(1).map(o => o.replace(/^[A-Z],?\s*/, '').trim()).filter(Boolean)
        current.stem = parts[0]
      }
    }
    if (current.type === 'fill' && current.correctAnswer) {
      current.fillAnswers = current.correctAnswer.split(/[,，、]/).map(s => s.trim()).filter(Boolean)
    }
    current.explanation = current.explanation || ''

    if (current.stem) questions.push({ ...current })
  }

  function startQuestion(stem, type, correctAnswer) {
    finishQuestion()
    current = {
      id: '', type: type || 'essay', stem, options: [], correctAnswer: correctAnswer || '',
      fillAnswers: [], referenceAnswer: '', explanation: '', createdAt: ''
    }
    optionLines = []
  }

  for (const line of lines) {
    // Section headers: Chinese 一、判断, 二、选择题, etc.
    const secMatch = line.match(/^[一二三四五六七八九十]+[.,\s、]*(判断|选择题|不定项选择题|简答题|填空题|选择|填空)/)
    const secMatch2 = line.match(/^[\u4E00-\u9FFF]{0,3}[\.,\s、]*(判断|选择|简答|填空)题?/)
    if (secMatch || (secMatch2 && !/^\d/.test(line))) {
      finishQuestion()
      const label = (secMatch || secMatch2)[1]
      if (/判断/.test(label)) currentSection = '判断'
      else if (/选择|不定项/.test(label)) currentSection = '选择题'
      else if (/简答/.test(label)) currentSection = '简答题'
      else if (/填空/.test(label)) currentSection = '填空题'
      else currentSection = ''
      current = null
      continue
    }

    // Section headers: English "Part 1: Multiple Choice", "Section A: True/False"
    const engSec = line.match(/^(?:Part|Section)\s+\w+\s*[:：]\s*(.+)/i)
    if (engSec) {
      finishQuestion()
      const label = engSec[1].toLowerCase()
      if (/multiple\s*choice/i.test(label)) currentSection = '选择题'
      else if (/true\s*\/?\s*false|true or false/i.test(label)) currentSection = '判断'
      else if (/fill\s*in/i.test(label)) currentSection = '填空题'
      else if (/short\s*answer|essay/i.test(label)) currentSection = '简答题'
      else currentSection = ''
      current = null
      continue
    }

    // Answer marker: 【答案】, 正确答案：, Answer:, 答案：, 正确：, etc.
    const ansMatch = line.match(/^(?:【?\s*(?:答案|正确答案|参考答案|正确|Answer)\s*】?)[:：]?\s*(.+)/i)
    if (ansMatch) {
      const ans = ansMatch[1].trim()
      if (current && current.type === 'choice' && /^(对|正确|√|yes)$/i.test(ans)) {
        current.options = ['正确', '错误']
        current.correctAnswer = 'A'
      } else if (current && current.type === 'choice' && /^(错|错误|×|no)$/i.test(ans)) {
        current.options = ['正确', '错误']
        current.correctAnswer = 'B'
      } else if (current && current.type === 'choice' && /^[A-Da-d]/.test(ans)) {
        current.correctAnswer = ans.replace(/[^A-Da-d]/g, '').toUpperCase()
      } else if (current && current.type === 'fill') {
        current.correctAnswer = ans
      } else if (current) {
        current.referenceAnswer = ans
      }
      continue
    }

    // Explanation marker: 【解析】, 解析：, 详解：, 说明：, etc.
    const expMatch = line.match(/^(?:【?\s*(?:解析|说明|详解)\s*】?)[:：]?\s*(.+)/i)
    if (expMatch) {
      if (current) current.explanation = expMatch[1].trim()
      continue
    }

    // Option lines: A. xxx / A: xxx / A、xxx / A,xxx
    if (/^[A-Za-z]\s*[.、)）\s,:：]/.test(line)) {
      const parts = line.split(/\s+(?=[A-Za-z]\s*[.、)）\s,:：])/)
      for (const part of parts) {
        const m = part.match(/^([A-Za-z])\s*[.、)）\s,:：]\s*(.*)/)
        if (m) {
          const letter = m[1].toUpperCase()
          const text = m[2].trim()
          const selected = /正确|答案|right|correct|[√×✓✗]/i.test(text)
          const clean = text.replace(/[(（][^)）]*(正确|答案|right|correct)[^)）]*[)）]/gi, '').trim()
          optionLines.push({ letter, text: clean || text, selected })
        }
      }
      if (current) current.type = 'choice'
      continue
    }

    // Numbered question: 1. stem / 1) stem / 1】stem
    const numMatch = line.match(/^(\d+)[.,\s、)\]】]+(.*)/)
    if (numMatch) {
      const rest = numMatch[2].trim()

      // True/false with inline answer: stem (对) / stem (错) / stem (yes) / stem (no)
      const tfMatch = rest.match(/^(.*?)\(\s*(yes|no|对|错|正确|错误|√|×)\s*\)$/i)
      if (tfMatch && currentSection === '判断') {
        const stem = tfMatch[1].trim()
        const ans = tfMatch[2].toLowerCase()
        questions.push({
          id: '', type: 'choice', stem,
          options: ['正确', '错误'],
          correctAnswer: /yes|对|正确|√/.test(ans) ? 'A' : 'B',
          fillAnswers: [], referenceAnswer: '', explanation: '', createdAt: ''
        })
        current = null
        continue
      }

      // Inline answer in parentheses: stem (A) / stem (CD)
      const inlineAns = rest.match(/^([^(]*)\(\s*([A-Da-d]+)\s*\)/)
      if (inlineAns && currentSection === '选择题') {
        startQuestion(inlineAns[1].trim(), 'choice', inlineAns[2].toUpperCase())
        continue
      }

      // Bare answer at END: "方式  A", "方式A  .", "stem?AD"
      let bareAnsEnd = rest.match(/^(.+?)\s*([A-D]{1,2})\s*[,.]?\s*$/)
      if (bareAnsEnd) {
        const lastChar = bareAnsEnd[1][bareAnsEnd[1].length - 1]
        if (lastChar && /[A-Za-z0-9]/.test(lastChar)) bareAnsEnd = null
      }
      if (bareAnsEnd && currentSection === '选择题') {
        startQuestion(bareAnsEnd[1].trim(), 'choice', bareAnsEnd[2].toUpperCase())
        continue
      }

      // Bare answer at START: "B   是电子标签..."
      const bareAnsStart = rest.match(/^([A-D])\s{2,}(.*)/)
      if (bareAnsStart && currentSection === '选择题') {
        startQuestion(bareAnsStart[2].trim(), 'choice', bareAnsStart[1].toUpperCase())
        continue
      }

      // Bare answer EMBEDDED: "发布  D   频段" (2+ spaces both sides)
      const bareAnsMid = rest.match(/^(.+?)\s{2,}([A-D]{1,2})\s{2,}(.+)$/)
      if (bareAnsMid) {
        const before = bareAnsMid[1]
        const after = bareAnsMid[3]
        const lastChar = before[before.length - 1]
        if (!(lastChar && /[A-Za-z0-9]/.test(lastChar)) && currentSection === '选择题') {
          startQuestion((before + after).trim(), 'choice', bareAnsMid[2].toUpperCase())
          continue
        }
      }

      // Fill: blank markers in stem
      if (/\(\s*\)|[__]{2,}|——+/.test(rest)) {
        startQuestion(rest, 'fill', '')
        continue
      }

      // General numbered question
      startQuestion(rest, currentSection === '判断' ? 'choice' : 'essay', '')
      continue
    }

    // Line continuation — append to stem or referenceAnswer
    if (current) {
      if (current.referenceAnswer) {
        current.referenceAnswer += '\n' + line
      } else {
        current.stem = (current.stem + ' ' + line).trim()
      }
    }
  }

  finishQuestion()

  // Fallback: structured regex for exam-print style
  if (questions.length === 0) {
    const p1 = /(\d+)[.,\s]+([^A]*)A[.,\s]([^B]*)B[.,\s]([^C]*)C[.,\s]([^D]*)D[.,\s]([^答]*)答案[:：]\s*([A-D])\s*(?:\n+\s*(?:解析|说明|详解)[:：]\s*([^\n]*))?/g
    let m
    while ((m = p1.exec(text)) !== null) {
      const opts = [m[3].trim(), m[4].trim(), m[5].trim(), m[6].trim()]
      const clean = opts.map(t => t.replace(/[(（][^)）]*(正确|答案|right|correct)[^)）]*[)）]/gi, '').trim())
      questions.push({
        id: '', type: 'choice', stem: m[2].trim(), options: clean,
        correctAnswer: m[7].trim().toUpperCase(),
        fillAnswers: [], referenceAnswer: '', explanation: (m[8] || '').trim(), createdAt: ''
      })
    }
  }

  // Generate warnings for missing critical data
  const warnings = []
  questions.forEach((q, i) => {
    const num = i + 1
    if (q.type === 'choice' && !q.correctAnswer) {
      warnings.push(`第${num}题（选择题）缺少正确答案`)
    }
    if (q.type === 'choice' && q.options.length < 2) {
      warnings.push(`第${num}题选项不足`)
    }
    if (q.type === 'fill' && (!q.fillAnswers.length || q.fillAnswers.every(a => !a.trim()))) {
      warnings.push(`第${num}题（填空题）缺少正确答案`)
    }
  })

  return { questions, warnings }
}

module.exports = { parseQuestions }
