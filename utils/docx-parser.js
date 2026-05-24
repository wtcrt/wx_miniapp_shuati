function inflate(data) {
  const output = []
  let pos = 0

  function readBits(n) {
    let val = 0
    for (let i = 0; i < n; i++) {
      val |= ((data[pos >> 3] >> (pos & 7)) & 1) << i
      pos++
    }
    return val
  }

  function readBytes(n) {
    const r = []
    for (let i = 0; i < n; i++) r.push(data[(pos >> 3) + i])
    pos += n * 8
    return r
  }

  const lenBase = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258]
  const lenExtra = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0]
  const distBase = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577]
  const distExtra = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13]

  function buildLookup(lengths) {
    const maxBits = lengths.reduce((m, v) => Math.max(m, v), 0)
    if (maxBits === 0) return { lookup: [], maxBits: 0 }
    const blCount = new Array(maxBits + 1).fill(0)
    for (const l of lengths) if (l > 0) blCount[l]++
    let code = 0
    const nextCode = []
    for (let bits = 1; bits <= maxBits; bits++) {
      code = (code + (blCount[bits - 1] || 0)) << 1
      nextCode[bits] = code
    }
    const codes = []
    for (let i = 0; i < lengths.length; i++) {
      const len = lengths[i]
      if (len > 0) {
        codes.push({ sym: i, code: nextCode[len], len })
        nextCode[len]++
      }
    }
    const size = 1 << maxBits
    const lookup = new Array(size)
    for (const { sym, code, len } of codes) {
      const base = code << (maxBits - len)
      for (let j = 0; j < (1 << (maxBits - len)); j++) {
        lookup[base + j] = { sym, len }
      }
    }
    return { lookup, maxBits }
  }

  function decodeSym(tbl) {
    let code = 0
    for (let i = 0; i < tbl.maxBits; i++) {
      code |= ((data[(pos + i) >> 3] >> ((pos + i) & 7)) & 1) << i
    }
    const entry = tbl.lookup[code]
    if (entry) { pos += entry.len; return entry.sym }
    return -1
  }

  const fixedLitLens = new Array(288)
  for (let i = 0; i <= 143; i++) fixedLitLens[i] = 8
  for (let i = 144; i <= 255; i++) fixedLitLens[i] = 9
  for (let i = 256; i <= 279; i++) fixedLitLens[i] = 7
  for (let i = 280; i <= 287; i++) fixedLitLens[i] = 8
  const fixedLit = buildLookup(fixedLitLens)
  const fixedDist = buildLookup(new Array(32).fill(5))

  function decompressBlock(litTbl, distTbl) {
    while (true) {
      const sym = decodeSym(litTbl)
      if (sym < 0) break
      if (sym < 256) { output.push(sym) }
      else if (sym === 256) { break }
      else {
        const idx = sym - 257
        let len = lenBase[idx]
        if (lenExtra[idx] > 0) len += readBits(lenExtra[idx])
        const dSym = decodeSym(distTbl)
        if (dSym < 0) break
        let dist = distBase[dSym]
        if (distExtra[dSym] > 0) dist += readBits(distExtra[dSym])
        for (let i = 0; i < len; i++) output.push(output[output.length - dist])
      }
    }
  }

  let last = false
  while (!last) {
    last = readBits(1) === 1
    const btype = readBits(2)
    if (btype === 0) {
      while (pos & 7) pos++
      const len = readBytes(2)[0] | (readBytes(2)[0] << 8)
      pos += 16
      for (let i = 0; i < len; i++) output.push(data[(pos >> 3) + i])
      pos += len * 8
    } else if (btype === 1) {
      decompressBlock(fixedLit, fixedDist)
    } else if (btype === 2) {
      const hl = readBits(5) + 257
      const hd = readBits(5) + 1
      const hcl = readBits(4) + 4
      const codeOrder = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]
      const clLens = new Array(19).fill(0)
      for (let i = 0; i < hcl; i++) clLens[codeOrder[i]] = readBits(3)
      const clTbl = buildLookup(clLens)
      const allLens = []
      while (allLens.length < hl + hd) {
        const s = decodeSym(clTbl)
        if (s < 0) break
        if (s < 16) { allLens.push(s) }
        else if (s === 16) { const r = readBits(2) + 3; const v = allLens[allLens.length - 1] || 0; for (let j = 0; j < r; j++) allLens.push(v) }
        else if (s === 17) { const r = readBits(3) + 3; for (let j = 0; j < r; j++) allLens.push(0) }
        else if (s === 18) { const r = readBits(7) + 11; for (let j = 0; j < r; j++) allLens.push(0) }
      }
      decompressBlock(buildLookup(allLens.slice(0, hl)), buildLookup(allLens.slice(hl, hl + hd)))
    }
  }

  return new Uint8Array(output)
}

function extractTextFromXml(xml) {
  // Method 1: Standard <w:t> extraction with paragraph boundaries
  const paras = []
  const pParts = xml.split('</w:p>')
  for (const p of pParts) {
    const tTags = []
    const tRe = /<w:t[^>]*>([^<]*)<\/w:t>/g
    let m
    while ((m = tRe.exec(p)) !== null) tTags.push(m[1])
    if (tTags.length > 0) {
      const line = tTags.join('').replace(/\r/g, '').replace(/&#xA;/g, '\n').replace(/&#xD;/g, '')
      if (line.trim()) paras.push(line.trim())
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
    xmlBytes = docEntry.compMethod === 0 ? raw : inflate(raw)
  } catch (e) {
    throw new Error('解压失败：' + e.message)
  }

  const xml = new TextDecoder('utf-8').decode(xmlBytes)

  // Check if decompression produced valid XML
  const head = xml.slice(0, 200).toLowerCase()
  if (!head.includes('<?xml') && !head.includes('<w:') && !head.includes('<body')) {
    // Try reading as plain text (some simple .docx might be stored differently)
    const text = xml.replace(/[^ -~]/g, ' ').replace(/\s+/g, ' ').trim()
    if (text.length > 10) return text
    // If still no content, try method 2 on the raw decompressed output
    const stripped = xml.replace(/<[^>]+>/g, '').trim()
    if (stripped) return stripped
    throw new Error('文件解析异常：解压后的内容不是有效的 XML')
  }

  return extractTextFromXml(xml)
}

module.exports = { extractDocxText }
