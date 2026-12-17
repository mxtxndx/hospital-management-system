import { extendTheme } from '@chakra-ui/react'

const font = 'var(--wl-font)'
const theme = extendTheme({
  config: { initialColorMode: 'light', useSystemColorMode: false },
  fonts: { body: font, heading: font },
  styles: {
    global: {
      body: {
        background: 'var(--wl-background)', color: 'var(--wl-ink)',
        fontVariantNumeric: 'tabular-nums', lineHeight: 1.55,
      },
    },
  },
  components: {
    Button: { baseStyle: { fontWeight: 500, borderRadius: 'var(--wl-radius-input)' } },
    Heading: { baseStyle: { fontWeight: 600, letterSpacing: '-0.025em' } },
    FormLabel: { baseStyle: { fontWeight: 500, mb: 2 } },
  },
})
export default theme
