const pako = require('./pako-inflate.min')

function extractTextFromXml(xml) {
  // Method 1: Standard <w:t> extraction with paragraph boundaries
  const paras = []
  const pParts = xml.split('</w:p>')
  for (const p of pParts) {
    const pWithBreaks = p.replace(/<w:br\s*\/?>/gi, '\n')
    const hasImage = /<w:drawing|<w:pict|<v:imagedata/i.test(p)
    const tTags = []
    const tRe = /<w:t[^>]*>([^<]*)<\/w:t>/g
    let m
    while ((m = tRe.exec(pWithBreaks)) !== null) tTags.push(m[1])
    if (tTags.length > 0) {
      const line = tTags.join('').replace(/\r/g, '').replace(/&#xA;/g, '\n').replace(/&#xD;/g, '')
      const text = line.trim()
      if (text) {
        paras.push(hasImage ? text + ' [无法加入图片]' : text)
      } else if (hasImage) {
        paras.push('[无法加入图片]')
      }
    } else if (hasImage) {
      paras.push('[无法加入图片]')
    }
  }
  if (paras.length > 0) return paras.join('\n')

  // Method 2: Generic tag stripping (for non-standard namespace prefixes)
  const stripped = xml
    .replace(/<[^>]+>/g, '')
    .replace(/\r/g, '')
    .replace(/&#xA;/g, '\n')
    .replace(/&#xD;/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .split('\n')
    .map(l => l.trim())
    .filter(l => l)
  if (stripped.length > 0) return stripped.join('\n')

  return ''
}

function decodeUTF8(bytes) {
  var out = [], i = 0, len = bytes.length, c, c2, c3, c4
  while (i < len) {
    c = bytes[i++]
    if (c < 128) {
      out.push(String.fromCharCode(c))
    } else if (c > 191 && c < 224) {
      c2 = bytes[i++]
      out.push(String.fromCharCode((c & 31) << 6 | c2 & 63))
    } else if (c > 223 && c < 240) {
      c2 = bytes[i++]; c3 = bytes[i++]
      out.push(String.fromCharCode((c & 15) << 12 | (c2 & 63) << 6 | c3 & 63))
    } else if (c > 239 && c < 248) {
      c2 = bytes[i++]; c3 = bytes[i++]; c4 = bytes[i++]
      var cp = ((c & 7) << 18 | (c2 & 63) << 12 | (c3 & 63) << 6 | c4 & 63) - 0x10000
      out.push(String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 0x3FF)))
    }
  }
  return out.join('')
}

function extractDocxText(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer)
  const dv = new DataView(arrayBuffer)

  function r16(o) { return dv.getUint16(o, true) }
  function r32(o) { return dv.getUint32(o, true) }
  function rStr(o, n) { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(bytes[o + i]); return s }

  // Find End of Central Directory
  let eocd = -1
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (r32(i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('无效的 ZIP 文件')

  const cdOff = r32(eocd + 16)
  const cdCount = r16(eocd + 10)

  // Find word/document.xml in central directory
  let docEntry = null
  let entryOff = cdOff
  for (let i = 0; i < cdCount; i++) {
    if (r32(entryOff) !== 0x02014b50) break
    const fNameLen = r16(entryOff + 28)
    const extraLen = r16(entryOff + 30)
    const commentLen = r16(entryOff + 32)
    const localOff = r32(entryOff + 42)
    const compSize = r32(entryOff + 20)
    const compMethod = r16(entryOff + 10)
    const fName = rStr(entryOff + 46, fNameLen)

    if (fName === 'word/document.xml') {
      const nLen = r16(localOff + 26)
      const eLen = r16(localOff + 28)
      docEntry = { offset: localOff + 30 + nLen + eLen, compSize, compMethod }
      break
    }
    entryOff += 46 + fNameLen + extraLen + commentLen
  }

  if (!docEntry) throw new Error('未找到 word/document.xml，请确认文件为有效的 .docx 格式')

  const raw = bytes.slice(docEntry.offset, docEntry.offset + docEntry.compSize)
  let xmlBytes
  try {
    xmlBytes = docEntry.compMethod === 0 ? raw : pako.inflateRaw(raw)
  } catch (e) {
    throw new Error('解压失败：' + e.message)
  }

  const xml = decodeUTF8(xmlBytes)

  // Check if decompression produced valid XML
  const head = xml.slice(0, 200).toLowerCase()
  if (!head.includes('<?xml') && !head.includes('<w:') && !head.includes('<body')) {
    const stripped = xml.replace(/<[^>]+>/g, '').trim()
    if (stripped) return stripped
    throw new Error('文件解析异常：解压后的内容不是有效的 XML')
  }

  return extractTextFromXml(xml)
}

module.exports = { extractDocxText }
