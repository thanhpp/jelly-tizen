import $L from '../../../services/i18n.js'
import { createSignal, onMount } from 'solid-js'
import { hasFocus } from '@solidtv/solid'
import ProfileCarousel, { carouselHeight } from '../account/ProfileCarousel.jsx'
import PillRow from '../account/PillRow.jsx'
import { switcherColors } from '../account/look.js'
import { rowFont, rowUiFont } from '../settings/rowFont.js'
import { getUserImageUrl } from '../../../services/jellyfinApi.js'
import { avatarsAvailable } from '../../../state/avatars.js'
import { getStore } from '../../../state/store.js'

// The account menu, opened from the nav's avatar: the signed-in user over a dark scrim, with
// Choose an avatar when the server offers it and Sign Out. It's drawn in the theme's accent. It
// takes focus as it mounts, keeps every key, and tells the holder what was picked through
// onAccountMenu(action), Back being 'close'.
export default function AccountMenu(props) {
  const store = getStore()
  const [items, setItems] = createSignal([])
  const [start, setStart] = createSignal(0)
  const [signedIn, setSignedIn] = createSignal('')
  const [canAvatar, setCanAvatar] = createSignal(false)
  const colors = switcherColors()
  let carousel
  let pills
  let open = false
  const tell = (action) => props.onAccountMenu && props.onAccountMenu(action)
  const pillList = () => {
    const list = []
    if (canAvatar()) list.push({ id: 'avatar', label: $L('Choose an avatar') })
    list.push({ id: 'signOut', label: $L('Sign Out') })
    return list
  }
  // The carousel sits centered between the header and the pills (24dp padding), at the height the
  // face in the middle gives it, so it moves as that face's lines change, as Login's does.
  const carouselY = () => {
    const list = items()
    const h = list.length ? carouselHeight(list[start()] || list[0], list.length, 31.25) : 0
    return 110.28 + 40.07 + (832.85 - 80.14 - h) / 2
  }
  const focusPills = (id) => {
    pills.select(id)
    pills.setFocus()
  }
  onMount(async () => {
    const user = store.user
    setItems(user ? [{
      key: user.Id,
      id: user.Id,
      name: user.Name,
      imageUrl: getUserImageUrl(store.serverUrl, user.Id, user.PrimaryImageTag),
      badge: 'active',
      lines: [{ text: store.serverName || store.serverUrl }, { text: $L('Active'), accent: true }],
    }] : [])
    setSignedIn(user ? $L('Signed in as {user} on {server}').replace('{user}', user.Name || '').replace('{server}', store.serverName || '') : '')
    // Slow or failed, Choose an avatar just stays out of the pills.
    avatarsAvailable().then(setCanAvatar, () => setCanAvatar(false))
    open = true
    carousel.setIndex(start())
    if (items().length) carousel.setFocus()
    else focusPills('signOut')
  })
  const onPill = (id) => tell(id)
  return (
    <view
      ref={props.ref}
      width={1920}
      height={1080}
      color="#05070ee6"
      // Down goes from the carousel to the pill nearest its middle, and Up goes back.
      onDown={() => {
        if (!open || hasFocus(pills)) return true
        let best = 'signOut'
        let bestD = Infinity
        pills.laid().forEach((p) => {
          const d = Math.abs(p.x + p.w / 2 - 960)
          if (d < bestD) {
            bestD = d
            best = p.key
          }
        })
        focusPills(best)
        return true
      }}
      onUp={() => {
        if (items().length) carousel.setFocus()
        return true
      }}
      onBack={() => {
        tell('close')
        return true
      }}
      onKeyPress={() => true}
    >
      <text fontFamily={rowUiFont('bold')} fontSize={40.07} lineHeight={46.88} x={96.84} y={67.08} color={colors.base}>
        {$L('Account')}
      </text>
      <text
        fontFamily={rowFont(signedIn())}
        fontSize={25.044}
        lineHeight={29.3}
        x={1823.16}
        y={78.7}
        mountX={1}
        color={colors.base + 'a6'}
      >
        {signedIn() || ' '}
      </text>
      <ProfileCarousel
        ref={(n) => (carousel = n)}
        onPointerFace={() => carousel.setFocus()}
        y={carouselY()}
        items={items()}
        colors={colors}
        lineH={31.25}
        roboto
        onCarouselIndex={setStart}
        onCarouselActivate={() => tell('close')}
      />
      <PillRow ref={(n) => (pills = n)} y={943.13} pills={pillList()} colors={colors} onPill={onPill} onPointerPill={(id) => focusPills(id)} />
    </view>
  )
}
