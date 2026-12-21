import $L from '../services/i18n.js'
import { Index, batch, createMemo, createSelector, createSignal, onCleanup, onMount } from 'solid-js'
import Keyboard from '../ui/components/Keyboard.jsx'
import Ring from '../ui/components/Ring.jsx'
import LoginButton from '../ui/components/account/LoginButton.jsx'
import LoginField from '../ui/components/account/LoginField.jsx'
import {
  CARD_PAD, CODE_SIZE, FRAME_PAD, LOGO, addressRows, codeCells, descentShift, formatQuickConnectCode, foundRows, panelBox, stepCard,
} from '../ui/components/account/loginCards.js'
import { loginColors, spacingFor, textWidth, themeDy } from '../ui/components/account/look.js'
import { usesNativeKeyboard } from '../ui/components/account/nativeInput.js'
import { qrDataUrl } from '../ui/components/account/qr.js'
import { roboto } from '../ui/components/shell/MessageMarkdown.js'
import { fontFor, textReady, uiFont } from '../ui/text.js'
import { hex } from '../ui/color.js'
import { shadowColor, theme } from '../ui/theme.js'
import * as jellyfinApi from '../services/jellyfinApi.js'
import { generateCandidates, quickConnectApprovalUrl } from '../utils/serverUrl.js'
import {
  classifyError, detectServerType, getConnectionMessage, getSignInMessage, isSignInForbidden, isVersionSupported,
  supportsQuickConnectWebLink, INVALID_ADDRESS, SERVER_NOT_JELLYFIN, VERSION_UNSUPPORTED, INSECURE_CERT, MIN_SERVER_VERSION,
} from '../utils/connectionErrors.js'
import * as auth from '../state/auth.js'
import { reactive } from '../state/reactive.js'
import { enterApp } from '../state/shell/gate.js'
import { requestExit } from '../state/shell/exit.js'
import { router } from '../app/router.js'

// The sign-in screen for the one Jellyfin server: the address panel when no server is saved, then
// sign in with Quick Connect or a password. The layout is in ui/components/account/loginCards.js.
const QUICK_CONNECT_POLL = 5000
const SPECIFIC_FAILURES = [INVALID_ADDRESS, SERVER_NOT_JELLYFIN, VERSION_UNSUPPORTED]
const FOUND_TILE = { bg: '#aa5cc329', fg: '#c88be0' }
const NONE = '#00000000'
const CODE_FONT = roboto('bold')
// Corner to corner, which is 119 degrees on a 16:9 screen. The renderer's line runs the other way
// round from CSS's, hence the half turn.
const pageWash = () => ({ angle: ((119 + 180) * Math.PI) / 180, colors: loginColors().page, stops: [0, 0.5, 1] })
const PANEL_SHADOW = { color: shadowColor('#0000008c'), x: 0, y: 40.07, blur: 100.17, spread: 0 }

// The keyboard edits whichever field it opened on, and its Done is that field's Enter.
const FIELDS = {
  'username-input': { key: 'username', prop: 'username', purpose: 'username', password: false, row: 'user' },
  'password-input': { key: 'password', prop: 'password', purpose: 'password', password: true, row: 'pass' },
  'add-address-input': { key: 'address', prop: 'addressValue', purpose: 'url', password: false },
}

export default function Login() {
  const colors = createMemo(loginColors)
  const [fontsIn, setFontsIn] = createSignal(false)
  const s = reactive({
    loading: true,
    step: 'address',
    server: null,
    addressValue: '',
    dialog: null,
    dialogError: null,
    username: '',
    password: '',
    showQuickConnect: false,
    quickConnectCode: '',
    quickConnectLink: '',
    qrSrc: '',
    error: '',
    status: '',
    isConnecting: false,
    focusId: '',
    editing: '',
    keyboardOpen: false,
    scroll: 0,
    dormant: false,
  })
  const bold = uiFont('bold')
  const medium = uiFont('medium')
  const regular = uiFont()
  const T = {
    signIn: $L('Sign In'),
    quickConnect: $L('Quick Connect'),
    password: $L('Password'),
    qcInstruction: $L("Enter this code on your server's web dashboard:"),
    waiting: $L('Waiting for authorization...'),
    back: $L('Back'),
    username: $L('Username'),
    qrCaption: $L("Or scan this with a phone that's signed in to your server"),
    serverAddress: $L('Server Address'),
    connectToServer: $L('Connect to Server'),
    addressHelp: $L("The same address you'd open in a browser, including the port."),
    connect: $L('Connect'),
    worksWith: $L('Works with a Jellyfin server on your network or online.'),
    serverFound: $L('Server found'),
    continueNote: $L('Continue to sign in.'),
    otherAddress: $L('Use a different address'),
    continue: $L('Continue'),
    loading: $L('Loading...'),
  }

  let own
  let kb
  const fields = {}
  const timers = new Set()
  const later = (fn, ms) => {
    const id = setTimeout(() => {
      timers.delete(id)
      fn()
    }, ms)
    timers.add(id)
  }
  let qcTimer = null
  let qcRequest = 0
  let qcPolling = null
  let editingField = null
  let gone = false

  // Nothing draws focused while dormant: Back out of the TV's own keyboard leaves nothing focused,
  // and the next key only brings focus back to the field.
  const isFocus = createSelector(() => (s.dormant ? '' : s.focusId))
  const wake = () => {
    if (!s.dormant) return false
    s.dormant = false
    return true
  }
  const dlg = () => (s.dialog ? `${s.dialog.kind}:${s.dialog.step || ''}` : '')
  const showFrame = () => (s.loading ? 0 : 1)
  const showQr = () => s.showQuickConnect && supportsQuickConnectWebLink(s.server && s.server.version)
  const qrShown = () => (showQr() && s.qrSrc ? 1 : 0)
  const narrow = () => s.step === 'signin'
  const serverName = () => (s.server && s.server.name) || ''
  const logo = createMemo(() => {
    const L = narrow() ? LOGO.small : LOGO.big
    return { ...L, box: L.box + descentShift() }
  })
  const statusBoxH = () => (s.status && !s.dialog ? 77.07 + 26.71 : 0)
  const notice = () => {
    const e = s.dialogError
    if (!e) return null
    const warning = e.errorType === INSECURE_CERT
    const detail = warning || SPECIFIC_FAILURES.indexOf(e.errorType) >= 0 ? e.error : $L('Check the address and port, and that the server is running.')
    return { warning, detail, title: warning ? '' : $L('Unable to connect to server') }
  }
  const addressHint = () => (s.isConnecting ? $L('Checking {address}').replace('{address}', s.addressValue.trim()) : T.worksWith)
  // What the layout in loginCards.js reads besides the state.
  const derived = {
    get showQr() {
      return showQr()
    },
    get addressHint() {
      return addressHint()
    },
    get notice() {
      return notice()
    },
  }
  // Buttons size to their labels, so the layout runs again once the real widths are in.
  const card = createMemo(() => {
    fontsIn()
    return stepCard(s, derived, T)
  })
  const rows = () => card().rows
  const toggleBtns = () => rows().toggles || []
  const formBtns = () => rows().formButtons || []
  const mainW = () => rows().mainW || 0
  const keyboardOnPage = () => s.keyboardOpen && !s.dialog
  const frameH = () => 2 * FRAME_PAD + logo().box + statusBoxH() + card().h + (keyboardOnPage() ? 467.5 : 0)
  // The frame sits above center, with a fifth of the spare room above it.
  const frameTop = () => Math.max(0, 1080 - frameH()) * 0.2
  const cardTop = () => frameTop() + FRAME_PAD + logo().box + statusBoxH()
  const qcCells = createMemo(() => codeCells(s.quickConnectCode ? formatQuickConnectCode(s.quickConnectCode) : ''))
  const addr = createMemo(() => {
    fontsIn()
    return addressRows(s, derived, T)
  })
  const found = createMemo(() => {
    fontsIn()
    return foundRows(s.dialog && s.dialog.server, T)
  })
  const panel = () => panelBox(s.dialog, s.keyboardOpen, addr().h, found().h)
  const foundServer = () => (s.dialog && s.dialog.server) || null
  const foundChips = createMemo(() => {
    fontsIn()
    const f = foundServer()
    if (!f) return []
    const chips = ['Jellyfin']
    if (f.version) chips.push(`${$L('Version')} ${f.version}`)
    let x = 0
    return chips.map((label) => {
      const w = textWidth(label, 20.035, 'medium') + 33.39
      const out = { label, x, w }
      x += w + 10.02
      return out
    })
  })

  // The page holds focus (on `own`) for its own buttons and fields, and passes it to the keyboard.
  const applyFocus = () => {
    if (gone) return
    if (s.keyboardOpen) kb.setFocus()
    else own.setFocus()
  }
  const focusOn = (id) => {
    batch(() => {
      s.focusId = id
      s.dormant = false
    })
    applyFocus()
  }
  const focusLater = (id) => later(() => focusOn(id), 100)
  // The Magic Remote's cursor focuses a control, and OK then presses it like Enter (app/pointer.js).
  const over = (id) => () => {
    if (s.keyboardOpen) return
    if (s.focusId !== id) focusOn(id)
  }
  // What takes focus on screen now, top to bottom, side by side within a row.
  const focusRows = () => {
    const d = s.dialog
    if (d && d.kind === 'add') {
      if (d.step === 'address') return s.isConnecting ? [] : [['add-close-btn'], ['add-address-input'], ['add-connect-btn']]
      if (d.step === 'found') return [['add-other-address-btn', 'add-continue-btn']]
    }
    if (s.step !== 'signin') return []
    const enabled = (list) => (list || []).filter((b) => !b.disabled).map((b) => b.id)
    const r = rows()
    const out = [['qc-toggle-btn', 'pw-toggle-btn']]
    if (r.qc) out.push(['back-btn'])
    else {
      if (!s.isConnecting) out.push(['username-input'], ['password-input'])
      out.push(enabled(r.formButtons))
    }
    return out
  }
  const isDisabled = (id) => (rows().formButtons || []).some((b) => b.id === id && b.disabled)
  // Up and Down land on the item in the next row whose middle is nearest the one focus left.
  const centerOf = (id) => {
    const r = rows()
    const hit = [r.toggles, r.formButtons].flatMap((list) => list || []).find((b) => b.id === id)
    if (hit) return hit.x + hit.w / 2
    if (id === 'add-close-btn') return 756
    if (id === 'add-other-address-btn') return found().otherX
    if (id === 'add-continue-btn') return found().continueX
    return (r.mainW || 892.9) / 2
  }
  const moveFocus = (dRow, dCol) => {
    const list = focusRows()
    let r = -1
    list.forEach((row, i) => {
      if (row.indexOf(s.focusId) >= 0) r = i
    })
    if (r < 0) {
      const first = list.length ? list[0].filter((id) => !isDisabled(id))[0] : null
      if (first) focusOn(first)
      return
    }
    if (dCol) {
      const next = list[r].indexOf(s.focusId) + dCol
      if (next >= 0 && next < list[r].length && !isDisabled(list[r][next])) focusOn(list[r][next])
      return
    }
    r += dRow
    if (r < 0 || r >= list.length || !list[r].length) return
    const from = centerOf(s.focusId)
    let best = list[r][0]
    let bestD = Infinity
    list[r].forEach((id) => {
      const dist = Math.abs(centerOf(id) - from)
      if (dist < bestD) {
        bestD = dist
        best = id
      }
    })
    if (!isDisabled(best)) focusOn(best)
  }

  const stopQuickConnect = () => {
    if (qcTimer) clearInterval(qcTimer)
    qcTimer = null
    qcRequest++
    batch(() => {
      s.quickConnectCode = ''
      s.quickConnectLink = ''
      s.qrSrc = ''
    })
  }
  const finishLogin = async () => {
    stopQuickConnect()
    await enterApp(router)
  }

  const showAddressPanel = () => {
    stopQuickConnect()
    batch(() => {
      s.dialogError = null
      s.addressValue = (s.server && s.server.url) || ''
      s.dialog = { kind: 'add', step: 'address' }
    })
    focusLater('add-address-input')
  }
  const goToSignIn = (server, error = '') => {
    stopQuickConnect()
    batch(() => {
      s.server = server
      s.username = ''
      s.password = ''
      s.error = error
      s.status = ''
      s.dialog = null
      s.showQuickConnect = true
      s.step = 'signin'
    })
    startQuickConnect()
  }
  // The saved server is shown again whatever it answers, so a server that is down still keeps its address.
  const openSavedServer = async (url) => {
    jellyfinApi.setServer(url)
    let info = null
    let error = ''
    try {
      info = await jellyfinApi.api.getPublicInfo()
    } catch (e) {
      error = getConnectionMessage(classifyError(e))
    }
    if (gone) return
    goToSignIn({ url, name: (info && info.ServerName) || url, version: (info && info.Version) || null }, error)
  }
  // First screen on arrival: a saved server goes straight to its sign-in, anything else asks for an address.
  const bootstrap = async () => {
    const url = await auth.savedServerUrl()
    if (gone) return
    if (url) openSavedServer(url)
    else showAddressPanel()
  }

  const probeServer = async (input) => {
    const candidates = generateCandidates(input)
    if (!candidates.length) return { error: getConnectionMessage(INVALID_ADDRESS), errorType: INVALID_ADDRESS }
    let lastErrorType = null
    for (const candidate of candidates) {
      s.status = $L('Trying {url}...').replace('{url}', candidate)
      jellyfinApi.setServer(candidate)
      try {
        const info = await jellyfinApi.api.getPublicInfo()
        if (!info) continue
        if (detectServerType(info.ProductName, info.Version) !== 'jellyfin') {
          lastErrorType = SERVER_NOT_JELLYFIN
          continue
        }
        if (!isVersionSupported(info.Version)) {
          return {
            error: $L('Server version {version} is not supported. Minimum: {minimum}.').replace('{version}', info.Version).replace('{minimum}', MIN_SERVER_VERSION),
            errorType: VERSION_UNSUPPORTED,
          }
        }
        return { server: { url: candidate, name: info.ServerName || candidate, version: info.Version || null } }
      } catch (err) {
        // A cert rejection is the most actionable diagnosis, so a later network failure doesn't mask it.
        if (lastErrorType !== INSECURE_CERT) lastErrorType = classifyError(err) || lastErrorType
      }
    }
    return { error: getConnectionMessage(lastErrorType), errorType: lastErrorType }
  }
  // The address is shown as found first, so it can be corrected before signing in.
  const connectTo = async (input) => {
    s.isConnecting = true
    s.dialogError = null
    const result = await probeServer(input)
    batch(() => {
      s.status = ''
      s.isConnecting = false
    })
    if (result.error) {
      s.dialogError = result
      focusLater('add-connect-btn')
      return
    }
    s.dialog = { kind: 'add', step: 'found', server: result.server }
    focusLater('add-continue-btn')
  }

  const signIn = async (name, secret) => {
    if (!s.server || !name) return false
    batch(() => {
      s.isConnecting = true
      s.error = ''
      s.status = $L('Signing in...')
    })
    try {
      await auth.login(s.server.url, name, secret, { serverName: s.server.name })
      await finishLogin()
      return true
    } catch (err) {
      batch(() => {
        s.status = ''
        s.isConnecting = false
        s.error = getSignInMessage(err)
      })
      return false
    }
  }
  const handleSignIn = () => {
    if (!s.username.trim()) return
    signIn(s.username.trim(), s.password)
  }

  const pollQuickConnect = async (secret) => {
    // A slow answer would otherwise overlap the next tick, and both could sign in.
    if (qcPolling === secret) return
    qcPolling = secret
    const request = qcRequest
    let busy = false
    try {
      const state = await jellyfinApi.api.getQuickConnectState(secret)
      // Cancelled (Password, Back, page left) while the poll was out: an approval must not sign in.
      if (request !== qcRequest) return
      if (state.Expired) {
        stopQuickConnect()
        startQuickConnect()
        return
      }
      if (!state.Authenticated) return
      stopQuickConnect()
      s.status = $L('Signing in...')
      busy = true
      s.isConnecting = true
      await auth.completeQuickConnect(s.server.url, secret, { serverName: s.server.name })
      await finishLogin()
    } catch (err) {
      console.error('Quick Connect poll error:', err)
      // A cancelled poll leaves the flag to the sign-in it gave way to.
      if (busy) s.isConnecting = false
      // Once approved the code is gone, so a refusal has to be said or the screen stays on
      // "Waiting for authorization..."
      if (isSignInForbidden(err)) {
        batch(() => {
          s.error = getSignInMessage(err)
          s.status = ''
        })
      }
    } finally {
      if (qcPolling === secret) qcPolling = null
    }
  }
  const startQuickConnect = async () => {
    if (qcTimer || s.quickConnectCode) return
    const request = ++qcRequest
    try {
      const result = await jellyfinApi.api.initiateQuickConnect()
      if (request !== qcRequest || s.step !== 'signin' || !s.showQuickConnect) return
      if (!result || !result.Code || !result.Secret) return
      batch(() => {
        s.quickConnectCode = result.Code
        s.quickConnectLink = result.VerificationUriComplete || ''
      })
      qcTimer = setInterval(() => pollQuickConnect(result.Secret), QUICK_CONNECT_POLL)
      if (showQr()) s.qrSrc = qrDataUrl(quickConnectApprovalUrl(s.server && s.server.url, s.quickConnectCode))
      focusLater('back-btn')
    } catch (e) {
      if (request !== qcRequest) return
      s.error = $L('Quick Connect is disabled')
      selectPassword()
    }
  }
  const selectPassword = () => {
    stopQuickConnect()
    s.showQuickConnect = false
    focusLater('username-input')
  }
  const selectQuickConnect = () => {
    if (s.showQuickConnect || s.isConnecting) return
    batch(() => {
      s.showQuickConnect = true
      s.error = ''
    })
    startQuickConnect()
  }

  const closeAddressPanel = () => {
    if (!s.server) {
      requestExit()
      return
    }
    batch(() => {
      s.dialog = null
      s.dialogError = null
    })
    jellyfinApi.setServer(s.server.url)
    focusLater('back-btn')
  }
  const showAddressStep = () => {
    batch(() => {
      s.dialogError = null
      s.dialog = { kind: 'add', step: 'address' }
    })
    focusLater('add-address-input')
  }
  const submitAddress = () => {
    if (!s.addressValue.trim() || s.isConnecting) return
    connectTo(s.addressValue)
  }
  const continueToServer = () => {
    const f = foundServer()
    if (f) goToSignIn(f)
  }

  const revealField = (row) => {
    const top = cardTop() + CARD_PAD + 1 + (rows().form || 0) + (rows()[row] || 0)
    const docH = Math.max(1080, frameH())
    const target = Math.max(0, Math.min(docH - 1080, top - 1080 * 0.12))
    if (target > s.scroll) s.scroll = target
  }
  const onKeyboardChange = (text) => {
    const f = FIELDS[editingField]
    if (f) s[f.prop] = text
  }
  const fieldEnter = (id) => {
    if (id === 'username-input') focusLater('password-input')
    else if (id === 'password-input') handleSignIn()
    else if (id === 'add-address-input') submitAddress()
  }
  const onKeyboardClose = (submitted) => {
    const id = editingField
    editingField = null
    batch(() => {
      s.editing = ''
      s.keyboardOpen = false
      s.scroll = 0
    })
    focusOn(id)
    if (submitted) fieldEnter(id)
  }
  const openNative = (id) => {
    const f = FIELDS[id]
    const field = fields[id]
    editingField = id
    // The TV's keyboard covers the screen like this one's, so the screen makes the same room.
    batch(() => {
      s.editing = f.key
      s.keyboardOpen = true
    })
    if (!s.dialog && f.row) later(() => revealField(f.row), 200)
    const opened =
      field &&
      field.openNative({
        value: s[f.prop] || '',
        password: f.password,
        onChange: onKeyboardChange,
        onClose: (submitted, key) => {
          onKeyboardClose(submitted)
          if (key) moveFocus(key === 'up' ? -1 : 1, 0)
          else if (!submitted) s.dormant = true
        },
      })
    if (!opened) {
      batch(() => {
        s.editing = ''
        s.keyboardOpen = false
      })
    }
  }
  const openKeyboard = (id) => {
    const f = FIELDS[id]
    if (!f || s.isConnecting) return
    const recents = f.purpose === 'url' && s.server ? [s.server.url] : []
    editingField = id
    // Keyboard Style Native hands the field to the TV's own keyboard instead.
    if (usesNativeKeyboard()) {
      openNative(id)
      return
    }
    batch(() => {
      s.editing = f.key
      s.keyboardOpen = true
    })
    kb.open({ value: s[f.prop] || '', purpose: f.purpose, password: f.password, recents })
    kb.setFocus()
    // The page grows room under the card and pulls the field toward the top, above the keys.
    if (!s.dialog && f.row) later(() => revealField(f.row), 200)
  }
  // The keyboard's own style picker chose Native, so the field goes to the TV's keyboard.
  const onKeyboardNative = () => {
    const id = editingField
    batch(() => {
      s.keyboardOpen = false
      s.scroll = 0
    })
    if (id) openNative(id)
  }

  // What OK does on the page's own focus.
  const activate = (id) => {
    if (FIELDS[id]) openKeyboard(id)
    else if (id === 'add-close-btn') closeAddressPanel()
    else if (id === 'add-connect-btn') submitAddress()
    else if (id === 'add-other-address-btn') showAddressStep()
    else if (id === 'add-continue-btn') continueToServer()
    else if (id === 'qc-toggle-btn') selectQuickConnect()
    else if (id === 'pw-toggle-btn') {
      s.error = ''
      selectPassword()
    } else if (id === 'back-btn') goBack()
    else if (id === 'signin-btn') handleSignIn()
  }

  // Back walks back through the screens, and from the first one leaves.
  const goBack = () => {
    // Nothing is left while a sign-in or address check is under way, so the api keeps its server.
    if (s.isConnecting) return true
    if (s.dialog) {
      if (s.dialog.step === 'found') showAddressStep()
      else closeAddressPanel()
      return true
    }
    if (s.step === 'signin') {
      showAddressPanel()
      return true
    }
    return false
  }

  onMount(async () => {
    // Buttons size to their labels, so the measuring faces come in first.
    await textReady()
    setFontsIn(true)
    if (gone) return
    s.loading = false
    bootstrap()
  })
  onCleanup(() => {
    gone = true
    timers.forEach((id) => clearTimeout(id))
    timers.clear()
    stopQuickConnect()
  })

  const errorFont = () => fontFor(s.error)
  const statusFont = () => fontFor(s.status)
  const centered = (w) => ({ maxWidth: w, contain: 'width', textAlign: 'center' })

  return (
    <view
      width={1920}
      height={1080}
      color="#ffffffff"
      linearGradient={pageWash()}
      forwardFocus={() => {
        applyFocus()
        return true
      }}
      onUp={() => {
        if (!wake()) moveFocus(-1, 0)
        return true
      }}
      onDown={() => {
        if (!wake()) moveFocus(1, 0)
        return true
      }}
      onLeft={() => {
        if (!wake()) moveFocus(0, -1)
        return true
      }}
      onRight={() => {
        if (!wake()) moveFocus(0, 1)
        return true
      }}
      onEnter={() => {
        if (wake()) return true
        activate(s.focusId)
        return true
      }}
      onBack={() => {
        s.dormant = false
        if (!goBack()) requestExit()
        return true
      }}
    >
      <view ref={own} width={1} height={1} />
      <view alpha={s.loading ? 1 : 0}>
        <Ring x={937} y={496.3} size={46.07} />
        <text
          fontFamily={regular}
          fontSize={23.374}
          lineHeight={33}
          x={960}
          y={556.55 + themeDy(23.374, regular)}
          mountX={0.5}
          color={theme().onSurface}
          letterSpacing={spacingFor(regular)}
        >
          {T.loading}
        </text>
      </view>

      <view alpha={showFrame()} y={-s.scroll} width={1920} height={Math.max(1080, frameH())}>
        <view x={960 - logo().w / 2} y={frameTop() + 26.71} width={logo().w} height={logo().h} src="resources/logo-and-text.webp" />
        <view x={960 - card().w / 2} y={frameTop() + 26.71 + logo().box} width={card().w} height={77.07} alpha={statusBoxH() ? 1 : 0}>
          <view width={card().w} height={77.07} borderRadius={20.03} color={theme().accentA(0.18)} border={{ width: 2, color: hex(theme().accentA(0.4)) }} />
          <text
            fontFamily={statusFont()}
            fontSize={21.704}
            lineHeight={33}
            x={card().w / 2}
            y={24.02 + themeDy(21.704, statusFont())}
            mountX={0.5}
            color={theme().accent}
            letterSpacing={spacingFor(statusFont())}
          >
            {s.status || ' '}
          </text>
        </view>
        <view x={960 - card().w / 2} y={cardTop()} width={card().w} height={card().h}>
          <view width={card().w} height={card().h} borderRadius={33.39} color={colors().card} border={colors().cardBorder} />

          <view alpha={s.step === 'signin' ? 1 : 0} x={54.43} y={54.43 + (rows().mainY || 0)}>
            <text
              y={3.68 + themeDy(40.07, bold)}
              fontFamily={bold}
              fontSize={40.07}
              lineHeight={33}
              x={mainW() / 2}
              mountX={0.5}
              color={theme().onSurface}
              letterSpacing={spacingFor(bold)}
            >
              {T.signIn}
            </text>
            <text
              fontFamily={regular}
              fontSize={20.035}
              lineHeight={33}
              x={mainW() / 2}
              y={41.52 + themeDy(20.035, regular)}
              mountX={0.5}
              color={theme().os(0.5)}
              letterSpacing={spacingFor(regular)}
            >
              {$L('Connecting to {serverName}').replace('{serverName}', serverName())}
            </text>
            <view>
              <Index each={toggleBtns()}>
                {(b) => <LoginButton x={b().x} w={b().w} y={112.73} kind="toggle" label={b().label} selected={b().selected} focused={isFocus(b().id)} onPointerOver={over(b().id)} />}
              </Index>
            </view>
            <view alpha={rows().qc ? 1 : 0} y={rows().qc || 0}>
              <text
                y={2.15 + themeDy(23.374, regular)}
                fontFamily={regular}
                fontSize={23.374}
                lineHeight={33}
                {...centered(mainW() || 1)}
                color={theme().os(0.7)}
                letterSpacing={spacingFor(regular)}
              >
                {T.qcInstruction}
              </text>
              <view alpha={s.quickConnectCode ? 1 : 0} x={mainW() / 2} y={rows().instrShift || 0}>
                <view>
                  <Index each={qcCells()}>
                    {(c) => (
                      <text fontFamily={CODE_FONT} fontSize={CODE_SIZE} lineHeight={33} x={c().x} y={79.75} mountX={0.5} color={theme().accent}>
                        {c().ch}
                      </text>
                    )}
                  </Index>
                </view>
                <Ring x={-23.04} y={132.78} size={46.07} tint={theme().accentA(0.7)} />
                <text
                  fontFamily={regular}
                  fontSize={20.035}
                  lineHeight={33}
                  y={207.14 + (rows().spinShift || 0) + themeDy(20.035, regular)}
                  mountX={0.5}
                  color={theme().os(0.5)}
                  letterSpacing={spacingFor(regular)}
                >
                  {T.waiting}
                </text>
              </view>
              <view alpha={!s.quickConnectCode && !s.error ? 1 : 0} y={rows().instrShift || 0}>
                <Ring x={mainW() / 2 - 36.73} y={66.39} size={73.46} thick={9} />
              </view>
              <text
                {...centered(mainW() || 1)}
                fontFamily={errorFont()}
                fontSize={23.374}
                lineHeight={33}
                y={((rows().qcError || 0) + 2.15) + themeDy(23.374, errorFont())}
                color={colors().error}
                alpha={s.error ? 1 : 0}
                letterSpacing={spacingFor(errorFont())}
              >
                {s.error || ' '}
              </text>
              <LoginButton x={(mainW() - (rows().backW || 0)) / 2} y={rows().qcBack || 0} w={rows().backW} label={T.back} focused={isFocus('back-btn')} onPointerOver={over('back-btn')} />
            </view>
            <view alpha={rows().form ? 1 : 0} y={rows().form || 0}>
              <LoginField
                ref={(n) => (fields['username-input'] = n)}
                y={rows().user || 0}
                w={892.9}
                value={s.username}
                placeholder={T.username}
                focused={isFocus('username-input')}
                onPointerOver={over('username-input')}
                editing={s.editing === 'username'}
                alpha={rows().user >= 0 ? 1 : 0}
              />
              <LoginField
                ref={(n) => (fields['password-input'] = n)}
                y={rows().pass || 0}
                w={892.9}
                value={s.password}
                placeholder={T.password}
                secret
                focused={isFocus('password-input')}
                onPointerOver={over('password-input')}
                editing={s.editing === 'password'}
                alpha={rows().pass >= 0 ? 1 : 0}
              />
              <text
                {...centered(mainW() || 1)}
                fontFamily={errorFont()}
                fontSize={23.374}
                lineHeight={33}
                y={((rows().formError || 0) + 2.15) + themeDy(23.374, errorFont())}
                color={colors().error}
                alpha={s.error ? 1 : 0}
                letterSpacing={spacingFor(errorFont())}
              >
                {s.error || ' '}
              </text>
              <view>
                <Index each={s.step === 'signin' ? formBtns() : []}>
                  {(b) => (
                    <LoginButton
                      x={b().x}
                      w={b().w}
                      y={rows().formButtonsY}
                      label={b().label}
                      focused={isFocus(b().id)} onPointerOver={over(b().id)}
                      busy={b().busy}
                      disabled={b().disabled}
                    />
                  )}
                </Index>
              </view>
            </view>
            <view alpha={qrShown()} x={mainW() + 66.78} y={(rows().qrY || 0) - (rows().mainY || 0)}>
              <view width={367.3} height={367.3} borderRadius={20.03} src={s.qrSrc || undefined} />
              <text
                {...centered(367.3)}
                fontFamily={regular}
                fontSize={20.035}
                lineHeight={33}
                y={382.5 + themeDy(20.035, regular)}
                color={theme().os(0.5)}
                letterSpacing={spacingFor(regular)}
              >
                {T.qrCaption}
              </text>
            </view>
          </view>
        </view>
      </view>

      <view alpha={dlg().indexOf('add:') === 0 ? 1 : 0} width={1920} height={1080} color="#05071099">
        <view x={525.9} y={panel().y} width={868.2} height={panel().h} borderRadius={40.07} color={NONE} shadow={PANEL_SHADOW} />
        <view x={525.9} y={panel().y} width={868.2} height={panel().h} borderRadius={40.07} color={colors().panel}>
          <view width={868.2} height={panel().h * 0.35} borderRadius={[40.07, 40.07, 0, 0]} colorTop={theme().os(0.08)} colorBottom="#ffffff00" />
          <view width={868.2} height={panel().h} borderRadius={40.07} color={NONE} border={{ width: 1, color: hex(theme().os(0.2)) }} />
          <view x={39.4} y={39.4}>
            <view alpha={dlg() === 'add:address' ? 1 : 0}>
              <text
                fontFamily={bold}
                fontSize={36.73}
                lineHeight={47.75}
                letterSpacing={-0.334 + spacingFor(bold)}
                y={10.05 + themeDy(36.73, bold)}
                color={theme().os(0.96)}
              >
                {T.connectToServer}
              </text>
              <text
                fontFamily={regular}
                fontSize={23.374}
                lineHeight={32.72}
                y={63.25 + themeDy(23.374, regular)}
                maxWidth={615.8}
                color={theme().os(0.62)}
                alpha={s.keyboardOpen ? 0 : 1}
                letterSpacing={spacingFor(regular)}
              >
                {T.addressHelp}
              </text>
              <LoginButton kind="round" icon="closeRounded" x={722.6} disabled={s.isConnecting} focused={isFocus('add-close-btn')} onPointerOver={over('add-close-btn')} />
              <text
                fontFamily={medium}
                fontSize={20.035}
                lineHeight={33}
                letterSpacing={0.5 + spacingFor(medium)}
                y={(addr().label + 1.84) + themeDy(20.035, medium)}
                color={theme().os(0.6)}
              >
                {T.serverAddress}
              </text>
              <LoginField
                ref={(n) => (fields['add-address-input'] = n)}
                look="address"
                y={addr().field}
                w={789.4}
                value={s.addressValue}
                placeholder="https://your-server.example.com"
                focused={isFocus('add-address-input')}
                onPointerOver={over('add-address-input')}
                editing={s.editing === 'address'}
              />
              <LoginButton
                kind="primary"
                y={addr().connect}
                w={789.4}
                label={T.connect}
                busy={s.isConnecting}
                disabled={s.isConnecting}
                focused={isFocus('add-connect-btn')}
                onPointerOver={over('add-connect-btn')}
              />
              <text
                fontFamily={regular}
                fontSize={20.035}
                lineHeight={28.05}
                y={(addr().hint + 1.84) + themeDy(20.035, regular)}
                maxWidth={789.4}
                color={theme().os(0.5)}
                alpha={s.keyboardOpen ? 0 : 1}
                letterSpacing={spacingFor(regular)}
              >
                {addressHint()}
              </text>
              <view alpha={notice() && !s.keyboardOpen ? 1 : 0} y={addr().notice}>
                <view
                  width={789.4}
                  height={addr().noticeH}
                  borderRadius={23.37}
                  color={addr().warning ? '#f5b43c14' : '#ef44441a'}
                  border={{ width: 1, color: hex(addr().warning ? '#f5b43c4d' : '#ef44444d') }}
                />
                <view
                  x={19.37}
                  y={19.37}
                  width={33.39}
                  height={33.39}
                  src={addr().warning ? 'icons/acc_shield.webp' : 'icons/acc_error.webp'}
                  color={addr().warning ? '#ffd27a' : '#ffb4b4'}
                />
                <text
                  fontFamily={bold}
                  fontSize={23.374}
                  lineHeight={33}
                  x={72.78}
                  y={20.52 + themeDy(23.374, bold)}
                  color="#ffb4b4"
                  letterSpacing={spacingFor(bold)}
                >
                  {addr().noticeTitle || ' '}
                </text>
                <text
                  fontFamily={regular}
                  fontSize={21.704}
                  lineHeight={31.47}
                  x={72.78}
                  y={(addr().noticeTextY + 1.99) + themeDy(21.704, regular)}
                  maxWidth={694.8}
                  color={addr().warning ? '#ffd27ad9' : '#ffb4b4d9'}
                  letterSpacing={spacingFor(regular)}
                >
                  {addr().noticeText || ' '}
                </text>
              </view>
            </view>
            <view alpha={dlg() === 'add:found' ? 1 : 0}>
              <view y={9.85} width={46.75} height={46.75} borderRadius={23.37} color="#34d39929">
                <view x={8.35} y={8.35} width={30.05} height={30.05} src="icons/acc_checkRounded.webp" color="#5ee0ae" />
              </view>
              <text
                fontFamily={bold}
                fontSize={36.73}
                lineHeight={47.75}
                letterSpacing={-0.334 + spacingFor(bold)}
                x={63.45}
                y={12.72 + themeDy(36.73, bold)}
                color={theme().os(0.96)}
              >
                {T.serverFound}
              </text>
              <view y={77.8} width={789.4} height={found().cardH}>
                <view width={789.4} height={found().cardH} borderRadius={30.05} color={theme().os(0.04)} border={{ width: 1, color: hex(theme().os(0.09)) }} />
                <view x={26.04} y={(found().cardH - 93.49) / 2} width={93.49} height={93.49} borderRadius={26.71} color={FOUND_TILE.bg}>
                  <view x={21.7} y={21.7} width={50.09} height={50.09} src="icons/acc_jellyfin.webp" color={FOUND_TILE.fg} />
                </view>
                <view x={142.9} y={(found().cardH - found().bodyH) / 2}>
                  <text
                    y={2.76 + themeDy(30.05, fontFor((foundServer() && foundServer().name) || '', 'bold'))}
                    fontFamily={fontFor((foundServer() && foundServer().name) || '', 'bold')}
                    fontSize={30.05}
                    lineHeight={35.23}
                    maxWidth={621.5}
                    maxLines={2}
                    color={theme().os(0.96)}
                    letterSpacing={spacingFor(fontFor((foundServer() && foundServer().name) || '', 'bold'))}
                  >
                    {(foundServer() && foundServer().name) || ' '}
                  </text>
                  <view y={found().chipsY}>
                    <Index each={foundChips()}>
                      {(c) => (
                        <view x={c().x} width={c().w} height={40.04}>
                          <view width={c().w} height={40.04} borderRadius={20.03} color={theme().os(0.07)} />
                          <text
                            fontFamily={medium}
                            fontSize={20.035}
                            lineHeight={26.7}
                            x={16.7}
                            y={8.52 + themeDy(20.035, medium)}
                            color={theme().os(0.85)}
                            letterSpacing={spacingFor(medium)}
                          >
                            {c().label || ' '}
                          </text>
                        </view>
                      )}
                    </Index>
                  </view>
                  <text
                    fontFamily={fontFor((foundServer() && foundServer().url) || '')}
                    fontSize={21.704}
                    lineHeight={25.43}
                    y={(found().addressY + 1.99) + themeDy(21.704, fontFor((foundServer() && foundServer().url) || ''))}
                    maxWidth={621.5}
                    maxLines={1}
                    color={theme().os(0.55)}
                    letterSpacing={spacingFor(fontFor((foundServer() && foundServer().url) || ''))}
                  >
                    {(foundServer() && foundServer().url) || ' '}
                  </text>
                </view>
              </view>
              <text
                fontFamily={regular}
                fontSize={23.374}
                lineHeight={32.72}
                y={(found().note + 2.15) + themeDy(23.374, regular)}
                maxWidth={789.4}
                color={theme().os(0.62)}
                letterSpacing={spacingFor(regular)}
              >
                {T.continueNote}
              </text>
              <LoginButton
                kind="ghost"
                x={found().otherX}
                w={found().otherW}
                y={found().actions}
                label={T.otherAddress}
                focused={isFocus('add-other-address-btn')}
                onPointerOver={over('add-other-address-btn')}
              />
              <LoginButton
                kind="primary"
                x={found().continueX}
                w={found().continueW}
                y={found().actions}
                label={T.continue}
                focused={isFocus('add-continue-btn')}
                onPointerOver={over('add-continue-btn')}
              />
            </view>
          </view>
        </view>
      </view>

      <Keyboard
        ref={(n) => (kb = n)}
        overlay
        onKeyboardChange={onKeyboardChange}
        onKeyboardClose={onKeyboardClose}
        onKeyboardNative={onKeyboardNative}
      />
    </view>
  )
}
