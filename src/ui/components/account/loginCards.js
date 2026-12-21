// The sign-in screen's layout at 1920x1080, as plain functions of the page's state, so Login.jsx
// only draws. `s` is the page's state, `t` its strings, and `d` what the
// page derives from both (whether the QR shows, the address hint and notice).
import { buttonWidth, fieldHeight, wrapRow } from './loginLayout.js'
import { textWidth, wrapLines } from './look.js'
import { faceMetrics, uiFont } from '../../text.js'

export const LOGO = { big: { h: 133.57, w: 591.8, box: 179.6 }, small: { h: 106.85, w: 473.4, box: 152.9 } }
export const FRAME_PAD = 26.71
export const CARD_PAD = 53.43
export const LINE = 33

// Jellyfin's six digits read 3+3.
export const formatQuickConnectCode = (code) => {
  if (code.length === 6) return `${code.slice(0, 3)} ${code.slice(3)}`
  if (code.length === 8) return `${code.slice(0, 4)} ${code.slice(4)}`
  return code
}

// The code is 48dp tall with 8dp between characters, each one centered in a monospace cell.
// shortcut: Roboto glyphs in monospace cells, not the TV's own monospace face. Ship a mono font
// if the shapes need to match too.
export const CODE_SIZE = 80.14
const CODE_CELL = CODE_SIZE * 0.6 + 13.36
export const codeCells = (text) => {
  const chars = String(text || '').split('')
  const left = -(chars.length * CODE_CELL) / 2
  return chars.map((ch, i) => ({ ch, x: left + i * CODE_CELL + (CODE_CELL - 13.36) / 2 }))
}

// The logo and the waiting spinner each sit on the baseline of a line set in the screen's face at
// 30px, so a face that reaches less far below the baseline than Roboto (8-bit Hero's) makes those
// lines shorter.
const below = (m) => m.desc * 30 + (33 - (m.asc + m.desc) * 30) / 2
export const descentShift = () => below(faceMetrics(uiFont())) - below(faceMetrics('roboto'))

// How wide a code runs, every character in its cell with the spacing after it.
const codeWidth = (text) => String(text || '').length * CODE_CELL

// With a QR the card is a row as wide as what's in it, up to the wide frame's 948dp less its
// padding, and whichever column is shorter is centered beside the other (Quick Connect's
// code is shorter than its QR). The caption under the QR wraps as long as it needs.
const QR_SIDE = 66.78 + 367.3 + 2 * CARD_PAD + 2
const QR_CARD_MAX = 948 * 1.66957 - 2 * 40.07
const qrColumnW = (natural) => Math.min(natural, QR_CARD_MAX - QR_SIDE)
const withQr = (rows, y, qr, mainW, caption) => {
  if (!qr) return { w: 1001.8, h: y + 2 * CARD_PAD + 2, rows }
  rows.captionLines = wrapLines(caption, 20.035, 'regular', 367.3).length
  const qrH = 367.3 + 13.36 + rows.captionLines * LINE
  const h = Math.max(y, qrH)
  rows.qrY = (h - qrH) / 2
  rows.mainY = (h - y) / 2
  return { w: mainW + 66.78 + 367.3 + 2 * CARD_PAD + 2, h: h + 2 * CARD_PAD + 2, rows }
}

// Title, the server line, Quick Connect and Password, then either the code (with its QR beside
// the column) or the fields with Back and Sign In.
const signInCard = (s, d, t) => {
  const rows = {}
  const qcMode = s.showQuickConnect
  // Beside a QR the column is as wide as its widest line.
  const code = s.quickConnectCode ? formatQuickConnectCode(s.quickConnectCode) : ''
  const mainW = d.showQr ? qrColumnW(Math.max(textWidth(t.qcInstruction, 23.374), codeWidth(code), 436.73)) : 892.9
  rows.mainW = mainW
  // A face wider than Roboto can push the instruction onto more lines beside the QR.
  rows.instrShift = (wrapLines(t.qcInstruction, 23.374, 'regular', mainW).length - 1) * LINE
  rows.spinShift = descentShift()
  let y = 39.68 + LINE
  rows.toggles = wrapRow([
    { id: 'qc-toggle-btn', label: t.quickConnect, selected: s.showQuickConnect, w: buttonWidth('toggle', t.quickConnect) },
    { id: 'pw-toggle-btn', label: t.password, selected: !s.showQuickConnect, w: buttonWidth('toggle', t.password) },
  ], mainW / 2)
  y += 30.05 + 10.02 + 72.12
  rows.user = -1
  rows.pass = -1
  if (qcMode) {
    rows.qc = y + 40.07
    let q = LINE + rows.instrShift
    if (s.quickConnectCode) q += 33.39 + LINE + 33.39 + 52.47 + rows.spinShift + 20.03 + LINE
    else if (!s.error) q += 33.39 + 79.4
    rows.qcError = q + 26.71
    if (s.error) q += 26.71 + wrapLines(s.error, 23.374, 'regular', mainW).length * LINE
    rows.qcBack = q + 30.05 + 10.02
    rows.backW = buttonWidth('outline', t.back)
    y = rows.qc + rows.qcBack + 78.79
  } else {
    rows.form = y + 40.07
    let f = 0
    rows.user = f
    f += fieldHeight('login', s.focusId === 'username-input') + 26.71
    rows.pass = f
    f += fieldHeight('login', s.focusId === 'password-input')
    rows.formError = f + 20.03
    if (s.error) f += 20.03 + wrapLines(s.error, 23.374, 'regular', mainW).length * LINE
    const label = t.signIn
    rows.formButtons = wrapRow([
      { id: 'back-btn', label: t.back, w: buttonWidth('outline', t.back) },
      { id: 'signin-btn', label, w: buttonWidth('outline', label), busy: s.isConnecting, disabled: s.isConnecting },
    ], mainW / 2)
    rows.formButtonsY = f + 30.05 + 10.02
    y = rows.form + rows.formButtonsY + 78.79
  }
  return withQr(rows, y, d.showQr, mainW, t.qrCaption)
}

export const stepCard = (s, d, t) => (s.step === 'signin' ? signInCard(s, d, t) : { h: 0, w: 0, rows: {} })

// The Add Server panel's address step: the header, the field, Connect, the hint and any notice.
// The hint and notice give way to the keyboard.
export const addressRows = (s, d, t) => {
  const kb = s.keyboardOpen
  const helpLines = kb ? 0 : wrapLines(t.addressHelp, 23.374, 'regular', 615.8).length
  const header = Math.max(66.78, 6.68 + 47.75 + (helpLines ? 6.68 + helpLines * 32.72 : 0))
  const label = header + 30.05
  const field = label + LINE + 13.36
  const connect = field + fieldHeight('address', s.focusId === 'add-address-input') + 20.03
  let h = connect + 80.14
  const hint = h + 16.7
  if (!kb) h = hint + wrapLines(d.addressHint, 20.035, 'regular', 789.4).length * 28.05
  const notice = h + 23.37
  const n = d.notice
  const out = { label, field, connect, hint, notice, noticeH: 0, noticeTextY: 18.37, warning: !!(n && n.warning), noticeTitle: '', noticeText: '' }
  if (n && !kb) {
    out.noticeTitle = n.title
    out.noticeText = n.detail
    out.noticeTextY = n.title ? 18.37 + LINE + 3.34 : 18.37
    out.noticeH = out.noticeTextY + wrapLines(n.detail, 21.704, 'regular', 694.8).length * 31.47 + 18.37
    h = notice + out.noticeH
  }
  out.h = h
  return out
}

// Server found: its card (two lines of name at most, the chips, the address), the note, then
// Use a different address and Continue at the right.
export const foundRows = (server, t) => {
  const nameLines = server ? Math.min(2, wrapLines(server.name, 30.05, 'bold', 621.5).length) : 1
  const chipsY = nameLines * 35.23
  const addressY = chipsY + 40.04 + 5.01 + 10.02
  const bodyH = addressY + 25.43
  const cardH = Math.max(93.49, bodyH) + 2 * 25.04 + 2
  const note = 77.8 + cardH + 23.37
  const actions = note + 32.72 + 33.39
  const continueW = buttonWidth('primary', t.continue)
  const otherW = buttonWidth('ghost', t.otherAddress)
  return {
    chipsY, addressY, bodyH, cardH, note, actions, continueW, otherW,
    continueX: 789.4 - continueW, otherX: 789.4 - continueW - 16.7 - otherW, h: actions + 80.14,
  }
}

// The panel's height and top, centered in the room above the keyboard when it's up.
export const panelBox = (dialog, keyboardOpen, addrH, foundH) => {
  if (!dialog || dialog.kind !== 'add') return { h: 0, y: 0 }
  let content = 0
  if (dialog.step === 'address') content = addrH
  else if (dialog.step === 'found') content = foundH
  const h = content + 2 * 38.4 + 2
  const room = 1080 - 40.07 - (keyboardOpen ? 601.04 : 40.07)
  const shown = Math.min(h, room)
  return { h: shown, y: 40.07 + (room - shown) / 2 }
}
